import type { RunState } from "@/lib/types";
import { claimSchema, policySchema } from "@/mcp/company-schemas";
import { resultOf, type ToolStep } from "./definition";

export const claimIn = (state: RunState) => resultOf(state, "look-up-claim", claimSchema);
export const policyIn = (state: RunState) => resultOf(state, "look-up-policy", policySchema);

export const lookUpClaim = (next: string): ToolStep => ({
  id: "look-up-claim",
  title: "Look up the claim",
  kind: "tool",
  tool: "look_up_claim",
  args: ({ claimId }) => ({ claimId }),
  output: claimSchema,
  next,
});

export const lookUpPolicy = (next: string): ToolStep => ({
  id: "look-up-policy",
  title: "Look up the policy",
  kind: "tool",
  tool: "look_up_policy",
  args: (state) => ({ policyNumber: claimIn(state).policyNumber }),
  output: policySchema,
  next,
});
