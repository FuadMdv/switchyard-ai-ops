import type { Task } from "@/lib/types";
import { findStep } from "@/workflows/definition";
import { workflowOf } from "@/workflows";
import type { Platform } from "../platform";

export async function queueView({ deps: { store, clock } }: Platform) {
  const [tasks, runs, events] = await Promise.all([store.tasks(), store.runs(), store.events()]);
  const now = clock.now().toISOString();
  const line = (task: Task) => {
    const run = runs.find(({ id }) => id === task.runId)!;
    const workflow = workflowOf(run);
    const failures = events
      .filter(({ type, runId, stepId }) => (type === "step_failed" || type === "lease_expired") && runId === task.runId && stepId === task.stepId)
      .map(({ type, at, data }) => ({ at, error: type === "step_failed" ? String(data.error) : "The worker went silent" }));
    return { ...task, failures, workflowId: run.workflowId, workflowTitle: workflow.title, claimId: run.claimId, stepTitle: findStep(workflow, task.stepId).title, runStatus: run.status };
  };
  const queued = tasks.filter(({ status }) => status === "queued");
  /** Dead tasks stay in the list only until someone requeues or cancels the run. */
  const isOpen = ({ runId, stepId }: Task) => runs.some((run) => run.id === runId && run.stepId === stepId && ["dead_letter", "failed"].includes(run.status));
  return {
    now,
    due: queued.filter(({ runAfter }) => runAfter <= now).map(line),
    scheduled: queued.filter(({ runAfter }) => runAfter > now).map(line),
    leased: tasks.filter(({ status }) => status === "leased").map(line),
    dead: tasks.filter((task) => task.status === "dead" && isOpen(task)).map(line).reverse(),
    /** Steps that took more than one try, newest first. The ones still in `dead` are not repeated here. */
    retried: tasks.filter((task) => task.attempt > 1 && (task.status === "done" || (task.status === "dead" && !isOpen(task)))).map(line).reverse(),
    totals: {
      steps: tasks.length,
      firstTry: tasks.filter(({ status, attempt }) => status === "done" && attempt === 1).length,
      done: tasks.filter(({ status }) => status === "done").length,
      retries: events.filter(({ type }) => type === "retry_scheduled").length,
      takenOver: events.filter(({ type }) => type === "lease_expired").length,
      deadEver: tasks.filter(({ status }) => status === "dead").length,
    },
  };
}
export type Queue = Awaited<ReturnType<typeof queueView>>;
