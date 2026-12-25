import { after } from "@/lib/clock";
import type { Run, Task } from "@/lib/types";
import type { Change } from "@/store/store";
import { findStep, type Workflow } from "@/workflows/definition";
import { workflowOf } from "@/workflows";
import { retryDelay } from "./backoff";
import type { EngineDeps } from "./deps";
import { PermanentError, RetryableError, StaleWriteError } from "./errors";
import { logEvent } from "./log";
import { performStep, type StepResult } from "./perform-step";
import { canApply, nextStatus } from "./run-states";

/** Longer than the longest call a step can make, so a healthy worker never loses its task. */
export const LEASE_MS = 5 * 60_000;

/** Takes one due task, does its step and saves the result. Returns false when nothing is due. */
export async function workOnce(deps: EngineDeps, worker: string): Promise<boolean> {
  const now = deps.clock.now().toISOString();
  const claimed = await deps.store.claimTask(worker, now, after(now, LEASE_MS));
  if (!claimed) return false;
  const { task, takenOver } = claimed;

  const run = await deps.store.run(task.runId);
  if (!run || run.stepId !== task.stepId || !canApply(run.status, "claim")) {
    await deps.store.dropTask(task.id, now);
    return true;
  }

  const working: Run = { ...run, status: nextStatus(run.status, "claim") };
  let result: StepResult;
  let workflow: Workflow | null = null;
  try {
    workflow = workflowOf(run, deps.workflows);
    if (task.attempt > task.maxAttempts) throw new RetryableError("The worker stopped before it finished");
    result = await performStep({ deps, workflow, run: working, task });
  } catch (error) {
    result = { type: "failed", error, events: [] };
  }

  const at = deps.clock.now().toISOString();
  if (takenOver) result.events.unshift(logEvent(now, worker, "lease_expired", { stepId: task.stepId, attempt: task.attempt }));
  try {
    await deps.store.commit(changeFor(deps, { at, worker, workflow, run: working, task, result }));
  } catch (error) {
    // Someone canceled the run or took the task over while we worked. Their version stands.
    if (!(error instanceof StaleWriteError)) throw error;
  }
  return true;
}

/** Works until nothing is due. The cap stops a bug from looping forever. */
export async function workUntilIdle(deps: EngineDeps, worker: string, most = 200) {
  let done = 0;
  while (done < most && (await workOnce(deps, worker))) done++;
  return done;
}

type Finished = { at: string; worker: string; workflow: Workflow | null; run: Run; task: Task; result: StepResult };

function changeFor(deps: EngineDeps, finished: Finished): Change {
  const { at, worker, workflow, run, task, result } = finished;
  const where = { stepId: task.stepId, attempt: task.attempt };
  const { events, modelCall } = result;
  const done = { task, status: "done" as const };

  switch (result.type) {
    case "wait":
      return { at, run: { ...run, status: nextStatus(run.status, "ask") }, events, finishTask: done, newApproval: result.approval };
    case "hold":
      return { at, run: { ...run, status: nextStatus(run.status, "hold") }, events, finishTask: done };
    case "failed":
      return failureFor(deps, finished, result.error);
    case "advance": {
      const results = result.saved === undefined ? run.state.results : { ...run.state.results, [task.stepId]: result.saved };
      const moved: Run = { ...run, stepId: result.next, state: { ...run.state, results } };
      const completed = logEvent(at, worker, "step_completed", where);
      const next = findStep(workflow!, result.next);
      if (next.kind === "end") {
        return {
          at,
          run: { ...moved, status: nextStatus(run.status, "finish"), finishedAt: at, outcome: next.title },
          events: [...events, completed, logEvent(at, worker, "run_completed", {}, { outcome: next.title, needsPerson: next.needsPerson })],
          finishTask: done,
          modelCall,
        };
      }
      return {
        at,
        run: { ...moved, status: nextStatus(run.status, "advance") },
        events: [...events, completed],
        finishTask: done,
        enqueue: { id: deps.newId("task"), stepId: next.id, maxAttempts: workflow!.maxAttempts, runAfter: at },
        modelCall,
      };
    }
  }
}

function failureFor(deps: EngineDeps, { at, worker, run, task, result }: Finished, error: unknown): Change {
  const where = { stepId: task.stepId, attempt: task.attempt };
  const message = error instanceof Error ? error.message : String(error);
  // An error nobody sorted is a bug in our code, and running it again would only repeat it.
  const isRetryable = error instanceof RetryableError;
  const failed = logEvent(at, worker, "step_failed", where, { error: message, retryable: isRetryable, expected: isRetryable || error instanceof PermanentError });
  const events = [...result.events, failed];
  const { modelCall } = result;

  if (isRetryable && task.attempt < task.maxAttempts) {
    const delayMs = retryDelay(task.attempt, deps.random, error.retryAfterMs);
    const runAfter = after(at, delayMs);
    return {
      at,
      run: { ...run, status: nextStatus(run.status, "retry") },
      events: [...events, logEvent(at, worker, "retry_scheduled", where, { delayMs, runAfter })],
      finishTask: { task, status: "queued", error: message, runAfter },
      modelCall,
    };
  }
  const isExhausted = isRetryable;
  return {
    at,
    run: { ...run, status: nextStatus(run.status, isExhausted ? "exhaust" : "fail"), finishedAt: at },
    events: [...events, logEvent(at, worker, isExhausted ? "dead_lettered" : "run_failed", where, { error: message, attempts: task.attempt })],
    finishTask: { task, status: "dead", error: message },
    modelCall,
  };
}
