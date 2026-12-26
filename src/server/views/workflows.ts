import { PAYMENT_LIMIT_CENTS } from "@/engine/approval-policy";
import { toDollars } from "@/lib/pricing";
import { WORKFLOW_IDS } from "@/lib/types";
import { nextSteps } from "@/workflows/definition";
import { currentWorkflow } from "@/workflows";
import type { Platform } from "../platform";

export async function workflowsView({ deps: { store } }: Platform) {
  const [runs, events] = await Promise.all([store.runs(), store.events()]);
  const finishedSteps = events.filter(({ type }) => type === "step_completed");
  return {
    paymentLimitCents: PAYMENT_LIMIT_CENTS,
    workflows: WORKFLOW_IDS.map((id) => {
      const { version, title, purpose, allowedTools, dailyBudgetNanos, maxAttempts, first, steps } = currentWorkflow(id);
      const own = runs.filter(({ workflowId }) => workflowId === id);
      return {
        id,
        version,
        title,
        purpose,
        allowedTools,
        dailyBudgetDollars: toDollars(dailyBudgetNanos),
        maxAttempts,
        first,
        steps: steps.map((step) => ({
          id: step.id,
          title: step.title,
          kind: step.kind,
          tool: step.kind === "tool" ? step.tool : null,
          promptId: step.kind === "ai" ? step.task.promptId : null,
          guards: step.kind === "approval" ? step.guards : null,
          next: step.kind === "condition" ? step.branches.map(({ label, next }) => ({ label, to: next })) : nextSteps(step).map((to) => ({ label: null, to })),
          /** Runs standing at this step now. */
          runsHere: step.kind === "end" ? [] : own.filter((run) => run.stepId === step.id && !["canceled", "rejected"].includes(run.status)).map(({ id, claimId, status }) => ({ id, claimId, status })),
          /** Runs that have been through this step. */
          runsPassed: own.filter((run) => finishedSteps.some(({ runId, stepId }) => runId === run.id && stepId === step.id)).length,
        })),
        runs: own.length,
        finished: own.filter(({ status }) => status === "completed").length,
      };
    }),
  };
}

export type Workflows = Awaited<ReturnType<typeof workflowsView>>;

/** What the tool server offers, as it described itself over MCP, and which workflows may use it. */
export async function toolsView({ deps: { tools, store } }: Platform) {
  const calls = (await store.events()).filter(({ type }) => type === "tool_called");
  return (await tools.list()).map(({ name, title, description, inputSchema, annotations }) => {
    const used = calls.filter(({ data }) => data.tool === name);
    const lastGood = used.findLast(({ data }) => "output" in data);
    const failed = used.filter(({ data }) => "error" in data);
    return {
      name,
      title: title ?? name,
      description: description ?? "",
      inputSchema,
      readOnly: annotations?.readOnlyHint ?? false,
      destructive: annotations?.destructiveHint ?? false,
      allowedIn: WORKFLOW_IDS.filter((id) => currentWorkflow(id).allowedTools.includes(name)),
      /** The runs where a call failed, and how often, newest first. */
      failedIn: [...new Set(failed.map(({ runId }) => runId))].map((runId) => ({ runId, times: failed.filter((call) => call.runId === runId).length })).reverse(),
      calls: used.length,
      failedCalls: failed.length,
      /** The latest call that worked, as the history keeps it: without names, letters and accounts. */
      lastCall: lastGood ? { runId: lastGood.runId, at: lastGood.at, input: lastGood.data.input, output: lastGood.data.output } : null,
    };
  });
}
export type Tool = Awaited<ReturnType<typeof toolsView>>[number];
