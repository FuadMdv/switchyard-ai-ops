import { Refusal } from "@/lib/refusal";
import type { Approval, Person, PromptId, PromptPin, Run, WorkflowId } from "@/lib/types";
import type { Change, NewTask } from "@/store/store";
import { currentWorkflow, workflowOf } from "@/workflows";
import type { ToolStep, Workflow } from "@/workflows/definition";
import { findStep } from "@/workflows/definition";
import { hashAction } from "./approval-policy";
import type { EngineDeps } from "./deps";
import { StaleWriteError } from "./errors";
import { logEvent } from "./log";
import { canApply, nextStatus, type Signal } from "./run-states";

/** Things people do to runs. Each checks the rules again here, whatever the screen allowed. */

/** The version and model each prompt of a workflow uses right now. */
async function currentPins(deps: EngineDeps, workflow: Workflow) {
  const pins: Partial<Record<PromptId, PromptPin>> = {};
  for (const step of workflow.steps) {
    if (step.kind !== "ai") continue;
    const release = (await deps.store.releases(step.task.promptId)).at(-1);
    if (!release) throw new Refusal(409, `No version of ${step.task.promptId} is released yet.`);
    pins[step.task.promptId] = { version: release.version, model: release.model };
  }
  return pins;
}

const newTask = (deps: EngineDeps, workflow: Workflow, stepId: string, at: string): NewTask => ({
  id: deps.newId("task"),
  stepId,
  maxAttempts: workflow.maxAttempts,
  runAfter: at,
});

export async function startRun(deps: EngineDeps, { workflowId, claimId, by }: { workflowId: WorkflowId; claimId: string; by: string }) {
  const at = deps.clock.now().toISOString();
  const workflow = currentWorkflow(workflowId, deps.workflows);
  const pins = await currentPins(deps, workflow);
  const run: Run = {
    id: deps.newId("run"),
    workflowId,
    workflowVersion: workflow.version,
    claimId,
    status: "queued",
    stepId: workflow.first,
    startedBy: by,
    createdAt: at,
    updatedAt: at,
    finishedAt: null,
    outcome: null,
    pins,
    state: { claimId, results: {}, amendments: {}, amendedBy: null },
    revision: 0,
  };
  const created = logEvent(at, by, "run_created", {}, { claimId, workflowId, workflowVersion: workflow.version, pins });
  return deps.store.commit({ at, run, events: [created], enqueue: newTask(deps, workflow, workflow.first, at) });
}

async function loadFor(deps: EngineDeps, runId: string, signal: Signal) {
  const run = await deps.store.run(runId);
  if (!run) throw new Refusal(404, "There is no such run.");
  if (!canApply(run.status, signal)) throw new Refusal(409, "The run has moved on. Reload to see where it is now.");
  return run;
}

/** Turns "someone was faster" into a message a person can act on. */
async function save(deps: EngineDeps, change: Change) {
  try {
    return await deps.store.commit(change);
  } catch (error) {
    if (error instanceof StaleWriteError) throw new Refusal(409, "The run just changed. Reload and try again.");
    throw error;
  }
}

async function openApproval(deps: EngineDeps, runId: string) {
  return (await deps.store.approvals()).find((approval) => approval.runId === runId && approval.status === "pending") ?? null;
}

const closing = (approval: Approval, status: "expired" | "superseded", at: string) => ({
  id: approval.id,
  status,
  decidedBy: null,
  decidedAt: at,
  note: null,
});

export async function cancelRun(deps: EngineDeps, runId: string, person: Person, reason: string) {
  const run = await loadFor(deps, runId, "cancel");
  const at = deps.clock.now().toISOString();
  const approval = await openApproval(deps, runId);
  return save(deps, {
    at,
    run: { ...run, status: nextStatus(run.status, "cancel"), finishedAt: at, outcome: "Canceled" },
    events: [logEvent(at, person.id, "canceled", { stepId: run.stepId }, { reason })],
    dropTasks: true,
    closeApproval: approval ? closing(approval, "superseded", at) : undefined,
  });
}

/** Tries a failed run again from the step that failed, with the prompt versions released now. */
export async function requeueRun(deps: EngineDeps, runId: string, person: Person, reason: string) {
  const run = await loadFor(deps, runId, "requeue");
  const at = deps.clock.now().toISOString();
  const workflow = workflowOf(run, deps.workflows);
  const pins = await currentPins(deps, workflow);
  return save(deps, {
    at,
    run: { ...run, status: nextStatus(run.status, "requeue"), finishedAt: null, pins },
    events: [logEvent(at, person.id, "requeued", { stepId: run.stepId }, { reason, pins })],
    enqueue: newTask(deps, workflow, run.stepId, at),
  });
}

/** Continues a run that stopped at the daily budget. The budget is checked again before the call. */
export async function resumeRun(deps: EngineDeps, runId: string, person: Person) {
  const run = await loadFor(deps, runId, "resume");
  const at = deps.clock.now().toISOString();
  return save(deps, {
    at,
    run: { ...run, status: nextStatus(run.status, "resume") },
    events: [logEvent(at, person.id, "resumed", { stepId: run.stepId })],
    enqueue: newTask(deps, workflowOf(run, deps.workflows), run.stepId, at),
  });
}

/** Changes a value the run was waiting on. Any open approval was for the old value, so it is closed. */
export async function amendRun(deps: EngineDeps, runId: string, person: Person, values: Record<string, unknown>) {
  const run = await loadFor(deps, runId, "amend");
  const at = deps.clock.now().toISOString();
  const workflow = workflowOf(run, deps.workflows);
  const { amendments } = workflow;
  const parsed = amendments?.schema.safeParse(values);
  if (!amendments || !parsed?.success) throw new Refusal(422, "This value cannot be changed here.");
  const problem = amendments.check(run.state, parsed.data);
  if (problem) throw new Refusal(422, problem);

  const approval = await openApproval(deps, runId);
  const before = approval?.action.args ?? null;
  const events = [logEvent(at, person.id, "amended", { stepId: run.stepId }, { before, changed: parsed.data })];
  if (approval) events.push(logEvent(at, person.id, "approval_superseded", { stepId: run.stepId }, { approvalId: approval.id }));
  return save(deps, {
    at,
    run: {
      ...run,
      status: nextStatus(run.status, "amend"),
      state: { ...run.state, amendments: { ...run.state.amendments, ...parsed.data }, amendedBy: person.id },
    },
    events,
    closeApproval: approval ? closing(approval, "superseded", at) : undefined,
    enqueue: newTask(deps, workflow, run.stepId, at),
  });
}

/** Asks for approval again after the first request ran out of time. */
export async function askAgain(deps: EngineDeps, runId: string, person: Person) {
  const run = await loadFor(deps, runId, "ask_again");
  const at = deps.clock.now().toISOString();
  return save(deps, {
    at,
    run: { ...run, status: nextStatus(run.status, "ask_again") },
    events: [logEvent(at, person.id, "resumed", { stepId: run.stepId }, { reason: "Approval asked for again" })],
    enqueue: newTask(deps, workflowOf(run, deps.workflows), run.stepId, at),
  });
}

async function expire(deps: EngineDeps, run: Run, approval: Approval, at: string) {
  await save(deps, {
    at,
    run: { ...run, status: nextStatus(run.status, "expire") },
    events: [logEvent(at, "system", "approval_expired", { stepId: run.stepId }, { approvalId: approval.id })],
    closeApproval: closing(approval, "expired", at),
  });
}

/** Closes requests nobody answered in time. Runs with every worker tick. */
export async function expireApprovals(deps: EngineDeps) {
  const at = deps.clock.now().toISOString();
  let expired = 0;
  for (const approval of await deps.store.approvals()) {
    if (approval.status !== "pending" || approval.expiresAt > at) continue;
    const run = await deps.store.run(approval.runId);
    if (!run || run.status !== "waiting_approval") continue;
    await expire(deps, run, approval, at);
    expired++;
  }
  return expired;
}

/** Why this person may never decide this request, or null when they may. The screen shows the same words. */
export function decisionObjection(person: Person, approval: Approval, run: Run | null) {
  if (person.role !== "approver") return "Only an approver can decide this.";
  const asked = [approval.requestedBy, run?.startedBy].includes(person.id);
  return asked ? "You asked for this payment, so someone else has to decide." : null;
}

export type DecisionInput = { decision: "approve" | "reject"; actionHash: string; note: string };

/**
 * An approver agrees to, or refuses, one exact call. `actionHash` comes from the screen they were looking at, so a
 * request that changed in the meantime cannot be approved by accident.
 */
export async function decideApproval(deps: EngineDeps, approvalId: string, person: Person, { decision, actionHash, note }: DecisionInput) {
  const approval = (await deps.store.approvals()).find(({ id }) => id === approvalId);
  if (!approval) throw new Refusal(404, "There is no such request.");
  const run = await deps.store.run(approval.runId);
  const objection = decisionObjection(person, approval, run);
  if (objection) throw new Refusal(403, objection);
  if (approval.status !== "pending" || !run || !canApply(run.status, decision)) throw new Refusal(409, "This request is already closed.");
  const at = deps.clock.now().toISOString();
  if (approval.expiresAt <= at) {
    await expire(deps, run, approval, at);
    throw new Refusal(409, "This request has expired. Ask for approval again.");
  }

  const workflow = workflowOf(run, deps.workflows);
  const step = findStep(workflow, approval.stepId) as ToolStep;
  const current = hashAction({ runId: run.id, stepId: step.id, tool: step.tool, args: step.args(run.state) });
  if (actionHash !== approval.actionHash || current !== approval.actionHash) {
    throw new Refusal(409, "The payment changed after you opened it. Reload and check it again.");
  }

  const isApproved = decision === "approve";
  return save(deps, {
    at,
    run: {
      ...run,
      status: nextStatus(run.status, decision),
      finishedAt: isApproved ? null : at,
      outcome: isApproved ? null : "Rejected by an approver",
    },
    events: [logEvent(at, person.id, "approval_decided", { stepId: run.stepId }, { approvalId, decision, note, actionHash })],
    closeApproval: { id: approvalId, status: isApproved ? "approved" : "rejected", decidedBy: person.id, decidedAt: at, note },
    enqueue: isApproved ? newTask(deps, workflow, run.stepId, at) : undefined,
  });
}

