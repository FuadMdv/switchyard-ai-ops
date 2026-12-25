import { formatCents } from "@/lib/format";
import { fingerprint } from "@/lib/hash";
import type { Action, Approval } from "@/lib/types";

export const PAYMENT_LIMIT_CENTS = 500_000;
export const APPROVAL_VALID_MS = 24 * 60 * 60_000;

/**
 * Why this call needs a person, or null when it does not. The engine asks before every tool call, so a workflow that
 * forgets its approval step still cannot make a large payment.
 */
export function needsApproval(tool: string, args: Record<string, unknown>): string | null {
  if (tool !== "issue_payment") return null;
  const { amountCents } = args;
  if (typeof amountCents !== "number") return "The amount is not a number";
  return amountCents > PAYMENT_LIMIT_CENTS
    ? `${formatCents(amountCents)} is over the ${formatCents(PAYMENT_LIMIT_CENTS)} limit for automatic payments`
    : null;
}

/** An approval belongs to one exact call. Any change to the run, step, tool or arguments gives another hash. */
export const hashAction = (action: Action) => fingerprint(action);

export const isApprovalGood = (approval: Approval, actionHash: string, now: string) =>
  approval.status === "approved" && approval.actionHash === actionHash && approval.expiresAt > now;
