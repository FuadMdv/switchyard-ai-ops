import { toDollars } from "@/lib/pricing";
import type { ModelCall, Run } from "@/lib/types";
import { findStep } from "@/workflows/definition";
import { workflowOf } from "@/workflows";
import { nameOf } from "../people";

/** Sums in billionths and turns the total into dollars once, so screens never disagree by a rounding. */
export const dollarsOf = (calls: { costNanos: number }[]) => toDollars(calls.reduce((sum, { costNanos }) => sum + costNanos, 0));

/** One line of a run list. Every screen that lists runs uses this. */
export function runLine(run: Run, modelCalls: ModelCall[]) {
  const workflow = workflowOf(run);
  const step = findStep(workflow, run.stepId);
  return {
    id: run.id,
    workflowId: run.workflowId,
    workflowTitle: workflow.title,
    claimId: run.claimId,
    status: run.status,
    stepId: step.id,
    stepTitle: step.title,
    outcome: run.outcome,
    needsPerson: step.kind === "end" && step.needsPerson,
    startedBy: nameOf(run.startedBy)!,
    createdAt: run.createdAt,
    updatedAt: run.updatedAt,
    finishedAt: run.finishedAt,
    costDollars: dollarsOf(modelCalls.filter(({ runId }) => runId === run.id)),
  };
}
export type RunLine = ReturnType<typeof runLine>;
