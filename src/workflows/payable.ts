import type { Claim, Policy } from "@/mcp/company-schemas";
import type { EstimateReading } from "@/prompts/tasks/estimate-reviewer";

/** What can be paid today: the lines nobody questions, less the deductible, up to the policy limit. */
export function payableAmount(claim: Claim, policy: Policy, held: EstimateReading["held"]) {
  const lines = claim.estimate?.lines ?? [];
  const heldLines = new Set(held.map(({ line }) => line));
  const sum = (items: typeof lines) => items.reduce((total, { cents }) => total + cents, 0);
  const clearCents = sum(lines.filter(({ number }) => !heldLines.has(number)));
  const deductibleCents =
    claim.cause === "wind" || claim.cause === "hail" ? policy.windDeductibleCents : policy.deductibleCents;
  return {
    estimateCents: sum(lines),
    heldCents: sum(lines) - clearCents,
    deductibleCents,
    payableCents: Math.max(0, Math.min(clearCents, policy.limitCents) - deductibleCents),
  };
}
