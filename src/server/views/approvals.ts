import { decisionObjection } from "@/engine/actions";
import type { Approval, Person, Run } from "@/lib/types";
import { claimSchema } from "@/mcp/company-schemas";
import { estimateReviewer } from "@/prompts/tasks/estimate-reviewer";
import { resultOf } from "@/workflows/definition";
import { payableAmount } from "@/workflows/payable";
import { policyIn } from "@/workflows/shared-steps";
import { hasRole } from "../access";
import { nameOf } from "../people";
import type { Platform } from "../platform";

/** What an approver needs to see to judge a payment: every estimate line and how the amount came about. */
export function evidenceFor({ state }: Run) {
  const claim = resultOf(state, "look-up-claim", claimSchema);
  const { held, summary } = resultOf(state, "review-lines", estimateReviewer.output);
  return {
    customerName: claim.customerName,
    cause: claim.cause,
    lossDate: claim.lossDate,
    notice: claim.notice,
    contractor: claim.estimate?.contractor ?? null,
    lines: (claim.estimate?.lines ?? []).map((line) => {
      const hold = held.find((item) => item.line === line.number);
      return { ...line, held: hold ? { reason: hold.reason, note: hold.note } : null };
    }),
    summary,
    ...payableAmount(claim, policyIn(state), held),
  };
}

export function approvalLine(approval: Approval, run: Run, person: Person, now: Date) {
  const { action, requestedBy, decidedBy } = approval;
  const objection = decisionObjection(person, approval, run);
  return {
    ...approval,
    claimId: run.claimId,
    amountCents: Number(action.args.amountCents),
    requestedBy: nameOf(requestedBy)!,
    decidedBy: nameOf(decidedBy),
    minutesLeft: approval.status === "pending" ? Math.max(0, Math.floor((Date.parse(approval.expiresAt) - now.getTime()) / 60_000)) : null,
    canDecide: approval.status === "pending" && objection === null,
    /** Why not, in words for the screen. */
    objection: approval.status === "pending" ? objection : null,
  };
}

export async function approvalsView({ deps: { store, clock } }: Platform, person: Person) {
  const [approvals, runs] = await Promise.all([store.approvals(), store.runs()]);
  const runOf = (approval: Approval) => runs.find(({ id }) => id === approval.runId)!;
  const lines = approvals.map((approval) => approvalLine(approval, runOf(approval), person, clock.now()));
  const pending = lines.filter(({ status }) => status === "pending").sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  const mayRead = hasRole(person, "operator");
  return {
    pending: pending.map((line) => ({ ...line, evidence: mayRead ? evidenceFor(runs.find(({ id }) => id === line.runId)!) : null })),
    pendingCents: pending.reduce((sum, { amountCents }) => sum + amountCents, 0),
    closed: lines.filter(({ status }) => status !== "pending").reverse(),
  };
}
