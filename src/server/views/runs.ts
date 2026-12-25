import { actionsFor } from "@/engine/run-states";
import { formatDollars } from "@/lib/format";
import { Refusal } from "@/lib/refusal";
import type { Person, Run, RunEvent } from "@/lib/types";
import { plainError } from "@/lib/words";
import { claimSchema, paymentSchema } from "@/mcp/company-schemas";
import { coverageReader } from "@/prompts/tasks/coverage-reader";
import { letterWriter } from "@/prompts/tasks/letter-writer";
import { noticeReader } from "@/prompts/tasks/notice-reader";
import { nextSteps, resultOf, type Step } from "@/workflows/definition";
import { payableIn } from "@/workflows/estimate-review";
import { claimIn, policyIn } from "@/workflows/shared-steps";
import { workflowOf } from "@/workflows";
import { hasRole } from "../access";
import { nameOf } from "../people";
import type { Platform } from "../platform";
import type { RunFilter } from "../requests";
import { approvalLine, evidenceFor } from "./approvals";
import { dollarsOf, runLine } from "./shared";

/** Newest first. */
export async function listRuns({ deps: { store } }: Platform, filter: RunFilter = {}) {
  const [runs, calls] = await Promise.all([store.runs(), store.modelCalls()]);
  const matches = ({ workflowId, status, claimId }: Run) =>
    (!filter.workflow || workflowId === filter.workflow) &&
    (!filter.status || status === filter.status) &&
    (!filter.claim || claimId.toLowerCase().includes(filter.claim.toLowerCase()));
  return { runs: runs.filter(matches).map((run) => runLine(run, calls)).reverse(), total: runs.length };
}

export type StepState = "done" | "current" | "waiting" | "failed" | "ahead" | "skipped";

/** Every step of the run's workflow with where it stands. */
export function stepsOf(run: Run, events: RunEvent[]) {
  const done = new Set(events.filter(({ type }) => type === "step_completed").map(({ stepId }) => stepId!));
  return workflowOf(run).steps.map((step) => ({ step, state: stepState(step, run, done) }));
}

function stepState(step: Step, run: Run, done: Set<string>): StepState {
  if (done.has(step.id)) return "done";
  if (step.id !== run.stepId) return run.finishedAt || !canStillReach(run, step.id) ? "skipped" : "ahead";
  if (run.status === "completed") return "done";
  if (run.status === "failed" || run.status === "dead_letter") return "failed";
  if (["waiting_approval", "approval_expired", "budget_hold"].includes(run.status)) return "waiting";
  return run.finishedAt ? "skipped" : "current";
}

function canStillReach(run: Run, stepId: string) {
  const { steps } = workflowOf(run);
  const open = [run.stepId];
  const seen = new Set<string>();
  while (open.length) {
    const id = open.pop()!;
    if (id === stepId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    open.push(...nextSteps(steps.find((step) => step.id === id)!));
  }
  return false;
}

export async function runDetail({ deps: { store, clock } }: Platform, person: Person, runId: string) {
  const run = await store.run(runId);
  if (!run) throw new Refusal(404, "There is no such run.");
  const [events, allCalls, allTasks, allApprovals] = await Promise.all([store.events(runId), store.modelCalls(), store.tasks(), store.approvals()]);
  const workflow = workflowOf(run);
  const calls = allCalls.filter((call) => call.runId === runId);
  const tasks = allTasks.filter((task) => task.runId === runId);
  const isHandler = hasRole(person, "operator");
  const eventsOf = (stepId: string) => events.filter((event) => event.stepId === stepId);

  return {
    ...runLine(run, calls),
    purpose: workflow.purpose,
    pins: Object.entries(run.pins).map(([promptId, pin]) => ({ promptId, ...pin! })),
    steps: stepsOf(run, events).map(({ step, state }) => ({
      id: step.id,
      title: step.title,
      kind: step.kind,
      tool: step.kind === "tool" ? step.tool : null,
      promptId: step.kind === "ai" ? step.task.promptId : null,
      next: step.kind === "condition" ? step.branches.map(({ label, next }) => ({ label, to: next })) : nextSteps(step).map((to) => ({ label: null, to })),
      state,
      branchTaken: (eventsOf(step.id).findLast(({ type }) => type === "branch_taken")?.data.label as string | undefined) ?? null,
      attempts: tasks.filter(({ stepId }) => stepId === step.id).reduce((sum, { attempt }) => sum + attempt, 0),
      finishedAt: eventsOf(step.id).findLast(({ type }) => type === "step_completed")?.at ?? null,
      costDollars: dollarsOf(calls.filter(({ stepId }) => stepId === step.id)),
      latencyMs: calls.filter(({ stepId }) => stepId === step.id).reduce((sum, { latencyMs }) => sum + latencyMs, 0),
    })),
    events: events.map((event) => eventLine(event, workflow.steps)),
    modelCalls: calls.map(({ costNanos, ...call }) => ({ ...call, costDollars: dollarsOf([{ costNanos }]) })),
    approvals: allApprovals.filter((approval) => approval.runId === runId).map((approval) => approvalLine(approval, run, person, clock.now())),
    /** The task still in the queue, with the time of its next try. */
    waitingTask: tasks.find(({ status }) => status === "queued" || status === "leased") ?? null,
    actions: isHandler ? actionsFor(run.status).filter((action) => action !== "amend" || workflow.amendments) : [],
    /** Customer data. Viewers get null. */
    result: isHandler ? customerDataOf(run) : null,
  };
}

const eventLine = ({ actor, ...event }: RunEvent, steps: readonly Step[]) => ({
  ...event,
  actor: nameOf(actor)!,
  stepTitle: steps.find(({ id }) => id === event.stepId)?.title ?? null,
});

function customerDataOf(run: Run) {
  const { workflowId, state } = run;
  const claim = claimSchema.safeParse(state.results["look-up-claim"]).data;
  const payment = paymentSchema.safeParse(state.results["issue-payment"]).data;
  const hasEstimate = workflowId === "estimate-review" && "review-lines" in state.results;
  return {
    customerName: claim?.customerName ?? null,
    notice: claim?.notice ?? null,
    found: answerOf(run),
    payment: payment ?? null,
    /** The highest amount a person may set while the run waits. */
    mostPayableCents: hasEstimate ? payableIn(state) : null,
  };
}

/** The model's accepted answer next to the source it came from, or null before that step. */
function answerOf(run: Run) {
  const { state } = run;
  if ("read-notice" in state.results) return { kind: "notice" as const, ...resultOf(state, "read-notice", noticeReader.output) };
  if ("read-coverage" in state.results) {
    const reading = resultOf(state, "read-coverage", coverageReader.output);
    return { kind: "coverage" as const, ...reading, clause: policyIn(state).clauses.find(({ id }) => id === reading.clauseId)?.text ?? null };
  }
  if ("review-lines" in state.results) return { kind: "estimate" as const, ...evidenceFor(run) };
  if ("write-letter" in state.results) {
    const { updates, nextStep } = claimIn(state);
    return { kind: "letter" as const, ...resultOf(state, "write-letter", letterWriter.output), facts: nextStep ? [...updates, nextStep] : updates };
  }
  return null;
}
export type Answer = NonNullable<ReturnType<typeof answerOf>>;

/** Why the run stands still, in a few words. */
export function headlineOf({ status, approvals, events, stepTitle }: RunDetail): string {
  const amount = approvals.length ? formatDollars(approvals.at(-1)!.amountCents) : "";
  switch (status) {
    case "waiting_approval": return `Approve ${amount}`;
    case "approval_expired": return `${amount} was not decided in time`;
    case "budget_hold": return "The daily limit is used up";
    case "failed":
    case "dead_letter": return plainError(String(events.findLast(({ data }) => "error" in data)?.data.error ?? `${stepTitle} did not work`));
    default: return stepTitle;
  }
}
export type RunDetail = Awaited<ReturnType<typeof runDetail>>;

/** Every claim the platform has worked on, for the choice in "Start a run". */
export const claimIdsOf = async ({ deps: { store } }: Platform) => [...new Set((await store.runs()).map(({ claimId }) => claimId))].sort();
