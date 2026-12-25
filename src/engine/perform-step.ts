import { ask, promptLength } from "@/ai/ask";
import { officeDay } from "@/lib/clock";
import { highestCostNanos, toDollars } from "@/lib/pricing";
import type { Action, Approval, ModelCall, Run, Task } from "@/lib/types";
import type { NewEvent } from "@/store/store";
import { findStep, type AiStep, type ApprovalStep, type ConditionStep, type ToolStep, type Workflow } from "@/workflows/definition";
import { APPROVAL_VALID_MS, hashAction, isApprovalGood, needsApproval } from "./approval-policy";
import type { EngineDeps } from "./deps";
import { PermanentError, RetryableError } from "./errors";
import { logEvent } from "./log";

/** What happened in a step. Performing a step never saves anything itself: the worker does, in one go. */
export type StepResult = { events: NewEvent[]; modelCall?: ModelCall } & (
  | { type: "advance"; next: string; saved?: unknown }
  | { type: "wait"; approval: Approval }
  | { type: "hold" }
  | { type: "failed"; error: unknown }
);

type Work = { deps: EngineDeps; workflow: Workflow; run: Run; task: Task };

export function performStep(work: Work): Promise<StepResult> {
  const step = findStep(work.workflow, work.run.stepId);
  switch (step.kind) {
    case "ai":
      return performAi(work, step);
    case "tool":
      return performTool(work, step);
    case "approval":
      return performApproval(work, step);
    case "condition":
      return performCondition(work, step);
    case "end":
      throw new PermanentError(`${step.id} is an end, not work`);
  }
}

const timeOf = ({ deps }: Work) => deps.clock.now().toISOString();

function note(work: Work, type: NewEvent["type"], data: Record<string, unknown>) {
  const { run, task } = work;
  return logEvent(timeOf(work), task.leaseOwner ?? "worker", type, { stepId: run.stepId, attempt: task.attempt }, data);
}

async function performAi(work: Work, step: AiStep): Promise<StepResult> {
  const { deps, workflow, run, task } = work;
  const { promptId, maxOutputTokens } = step.task;
  const pin = run.pins[promptId];
  if (!pin) throw new PermanentError(`The run has no version of ${promptId}`);
  const prompt = (await deps.store.promptVersions(promptId)).find(({ version }) => version === pin.version);
  if (!prompt) throw new PermanentError(`${promptId} has no version ${pin.version}`);
  const input = step.input(run.state);

  const now = timeOf(work);
  const day = officeDay(now);
  const neededNanos = highestCostNanos(pin.model, promptLength(prompt, input), maxOutputTokens, day);
  const isWithinBudget = await deps.store.reserveSpend({
    taskId: task.id,
    workflowId: workflow.id,
    day,
    amountNanos: neededNanos,
    limitNanos: workflow.dailyBudgetNanos,
    now,
    expiresAt: task.leaseUntil!,
  });
  if (!isWithinBudget) {
    const data = { day, limitDollars: toDollars(workflow.dailyBudgetNanos), callCouldCostDollars: toDollars(neededNanos) };
    return { type: "hold", events: [note(work, "budget_blocked", data)] };
  }

  const answer = await ask(deps.models, { task: step.task, prompt, model: pin.model, input, subject: run.claimId, now });
  const at = timeOf(work);
  const accepted = answer.problems.length === 0;
  const { usage, latencyMs, source } = answer;
  const modelCall: ModelCall = {
    id: deps.newId("call"),
    runId: run.id,
    workflowId: workflow.id,
    stepId: step.id,
    attempt: task.attempt,
    promptId,
    promptVersion: pin.version,
    model: pin.model,
    usage,
    costNanos: answer.costNanos,
    latencyMs,
    source,
    accepted,
    at,
  };
  const called = note(work, "model_called", {
    promptId,
    promptVersion: pin.version,
    model: pin.model,
    source,
    usage,
    costDollars: toDollars(answer.costNanos),
    latencyMs,
    input,
    output: answer.output,
    problems: answer.problems,
  });
  if (!accepted) {
    // The same question can get a better answer, so this is worth another try. The refused answer still cost money.
    const error = new RetryableError(`The answer was refused: ${answer.problems.join("; ")}`);
    return { type: "failed", error, events: [called], modelCall };
  }
  return { type: "advance", next: step.next, saved: answer.output, events: [called], modelCall };
}

/** Finds an approval for exactly this call, or asks for one. Returns null when the call may go ahead. */
async function approvalGate(work: Work, action: Action): Promise<StepResult | null> {
  const { deps, run } = work;
  const reason = needsApproval(action.tool, action.args);
  if (!reason) return null;
  const now = timeOf(work);
  const actionHash = hashAction(action);
  const earlier = (await deps.store.approvals()).filter(({ runId }) => runId === run.id);
  if (earlier.some((approval) => isApprovalGood(approval, actionHash, now))) return null;

  const approval: Approval = {
    id: deps.newId("approval"),
    runId: run.id,
    stepId: action.stepId,
    action,
    actionHash,
    reason,
    requestedBy: run.state.amendedBy ?? run.startedBy,
    requestedAt: now,
    expiresAt: new Date(Date.parse(now) + APPROVAL_VALID_MS).toISOString(),
    status: "pending",
    decidedBy: null,
    decidedAt: null,
    note: null,
  };
  const { id: approvalId, expiresAt } = approval;
  return { type: "wait", approval, events: [note(work, "approval_requested", { approvalId, reason, expiresAt, action, actionHash })] };
}

const actionOf = (run: Run, step: ToolStep): Action => ({
  runId: run.id,
  stepId: step.id,
  tool: step.tool,
  args: step.args(run.state),
});

async function performTool(work: Work, step: ToolStep): Promise<StepResult> {
  const { deps, workflow, run } = work;
  const action = actionOf(run, step);
  const waiting = await approvalGate(work, action);
  if (waiting) return waiting;

  // One key per run and step: however often this step is tried, the tool does the work once.
  const idempotencyKey = `${run.id}:${step.id}`;
  const call = { tool: step.tool, input: action.args, idempotencyKey };
  try {
    const result = await deps.tools.call({ name: step.tool, args: action.args, allowed: workflow.allowedTools, idempotencyKey });
    const output = step.output.safeParse(result);
    if (!output.success) throw new PermanentError(`${step.tool} returned data in an unexpected shape`);
    return { type: "advance", next: step.next, saved: output.data, events: [note(work, "tool_called", { ...call, output: output.data })] };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { type: "failed", error, events: [note(work, "tool_called", { ...call, error: message })] };
  }
}

async function performApproval(work: Work, step: ApprovalStep): Promise<StepResult> {
  const guarded = findStep(work.workflow, step.guards) as ToolStep;
  const action = actionOf(work.run, guarded);
  const waiting = await approvalGate(work, action);
  if (waiting) return waiting;
  const isNeeded = needsApproval(action.tool, action.args) !== null;
  // A person may have lowered the amount until no approval was needed.
  return { type: "advance", next: step.next, events: isNeeded ? [] : [note(work, "approval_not_needed", { action })] };
}

async function performCondition(work: Work, step: ConditionStep): Promise<StepResult> {
  const branch = step.branches.find(({ when }) => !when || when(work.run.state))!;
  return { type: "advance", next: branch.next, events: [note(work, "branch_taken", { label: branch.label, next: branch.next })] };
}
