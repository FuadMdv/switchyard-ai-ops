import { StaleWriteError } from "@/engine/errors";
import { officeDay } from "@/lib/clock";
import type { Approval, EvalRun, ModelCall, PromptVersion, Release, Run, RunEvent, Task } from "@/lib/types";
import type { Change, Store } from "./store";

type Reservation = { workflowId: string; day: string; amountNanos: number; expiresAt: string };

export type MemoryTables = {
  runs: Map<string, Run>;
  tasks: Map<string, Task>;
  approvals: Map<string, Approval>;
  reservations: Map<string, Reservation>;
  events: RunEvent[];
  modelCalls: ModelCall[];
  promptVersions: PromptVersion[];
  releases: Release[];
  evalRuns: EvalRun[];
};
export const emptyTables = (): MemoryTables => ({
  runs: new Map(), tasks: new Map(), approvals: new Map(), reservations: new Map(),
  events: [], modelCalls: [], promptVersions: [], releases: [], evalRuns: [],
});

const copy = <T>(value: T): T => structuredClone(value);
const byPrompt = <T extends { promptId: string }>(items: T[], promptId?: string) =>
  copy(promptId ? items.filter((item) => item.promptId === promptId) : items);

/**
 * Keeps everything in this process. Each method finishes without an `await` in the middle, so no two calls can mix.
 * Values are copied on the way in and out, as they would be by a database.
 */
export function memoryStore(tables = emptyTables()): Store {
  const { runs, tasks, approvals, reservations, events, modelCalls, promptVersions, releases, evalRuns } = tables;

  function refuseIfStale({ run, finishTask, closeApproval }: Change) {
    const revision = runs.get(run.id)?.revision ?? 0;
    if (revision !== run.revision) throw new StaleWriteError(`Run ${run.id} was saved by someone else`);
    if (finishTask) {
      const held = tasks.get(finishTask.task.id);
      const { leaseOwner, attempt } = finishTask.task;
      if (held?.status !== "leased" || held.leaseOwner !== leaseOwner || held.attempt !== attempt) {
        throw new StaleWriteError(`Task ${finishTask.task.id} is no longer held by ${leaseOwner}`);
      }
    }
    if (closeApproval && approvals.get(closeApproval.id)?.status !== "pending") {
      throw new StaleWriteError(`Approval ${closeApproval.id} is already closed`);
    }
  }

  return {
    async commit(change) {
      refuseIfStale(change);
      const { at, run, finishTask, enqueue, modelCall, newApproval, closeApproval } = copy(change);
      const saved: Run = { ...run, revision: run.revision + 1, updatedAt: at };
      runs.set(run.id, saved);

      let sequence = events.reduce((last, event) => (event.runId === run.id ? event.sequence : last), 0);
      for (const event of copy(change.events)) events.push(Object.freeze({ ...event, runId: run.id, sequence: ++sequence }));

      if (finishTask) {
        const { task, status, error = null, runAfter } = finishTask;
        const lease = { leaseOwner: null, leaseUntil: null };
        const finishedAt = status === "queued" ? null : at;
        tasks.set(task.id, { ...task, ...lease, status, lastError: error, runAfter: runAfter ?? task.runAfter, finishedAt });
        reservations.delete(task.id);
      }
      if (change.dropTasks) {
        for (const task of tasks.values()) {
          if (task.runId === run.id && task.status === "queued") Object.assign(task, { status: "dropped", finishedAt: at });
        }
      }
      if (enqueue) {
        const blank = { attempt: 0, leaseOwner: null, leaseUntil: null, lastError: null, finishedAt: null };
        tasks.set(enqueue.id, { ...enqueue, ...blank, runId: run.id, status: "queued", createdAt: at });
      }
      if (modelCall) modelCalls.push(modelCall);
      if (closeApproval) Object.assign(approvals.get(closeApproval.id)!, closeApproval);
      if (newApproval) approvals.set(newApproval.id, newApproval);
      return copy(saved);
    },

    async claimTask(worker, now, leaseUntil) {
      const due = [...tasks.values()]
        .filter(({ status, runAfter, leaseUntil: until }) => (status === "queued" && runAfter <= now) || (status === "leased" && until! <= now))
        .sort((a, b) => a.runAfter.localeCompare(b.runAfter))[0];
      if (!due) return null;
      const takenOver = due.status === "leased";
      Object.assign(due, { status: "leased", leaseOwner: worker, leaseUntil, attempt: due.attempt + 1 });
      return { task: copy(due), takenOver };
    },

    async dropTask(taskId, at) {
      const task = tasks.get(taskId);
      if (task) Object.assign(task, { status: "dropped", finishedAt: at, leaseOwner: null, leaseUntil: null });
      reservations.delete(taskId);
    },

    async reserveSpend({ taskId, workflowId, day, amountNanos, limitNanos, now, expiresAt }) {
      const spent = modelCalls
        .filter((call) => call.workflowId === workflowId && officeDay(call.at) === day)
        .reduce((sum, call) => sum + call.costNanos, 0);
      const setAside = [...reservations]
        .filter(([id, item]) => id !== taskId && item.workflowId === workflowId && item.day === day && item.expiresAt > now)
        .reduce((sum, [, item]) => sum + item.amountNanos, 0);
      if (spent + setAside + amountNanos > limitNanos) return false;
      reservations.set(taskId, { workflowId, day, amountNanos, expiresAt });
      return true;
    },

    run: async (id) => copy(runs.get(id) ?? null),
    runs: async () => copy([...runs.values()]),
    events: async (runId) => copy(runId ? events.filter((event) => event.runId === runId) : events),
    tasks: async () => copy([...tasks.values()]),
    modelCalls: async () => copy(modelCalls),
    approvals: async () => copy([...approvals.values()]),

    promptVersions: async (promptId) => byPrompt(promptVersions, promptId),
    async addPromptVersion(added) {
      if (promptVersions.some(({ promptId, version }) => promptId === added.promptId && version === added.version)) {
        throw new StaleWriteError(`Version ${added.version} of ${added.promptId} already exists`);
      }
      promptVersions.push(Object.freeze(copy(added)));
    },
    releases: async (promptId) => byPrompt(releases, promptId),
    async addRelease(release) {
      releases.push(Object.freeze(copy(release)));
    },
    evalRuns: async (promptId) => byPrompt(evalRuns, promptId),
    async addEvalRun(run) {
      evalRuns.push(copy(run));
    },
  };
}
