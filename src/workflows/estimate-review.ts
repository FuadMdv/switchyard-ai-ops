import { z } from "zod";
import { needsApproval } from "@/engine/approval-policy";
import { formatCents } from "@/lib/format";
import { fromDollars } from "@/lib/pricing";
import type { RunState } from "@/lib/types";
import { paymentSchema } from "@/mcp/company-schemas";
import { estimateReviewer } from "@/prompts/tasks/estimate-reviewer";
import { aiStep, resultOf, type Workflow } from "./definition";
import { payableAmount } from "./payable";
import { claimIn, lookUpClaim, lookUpPolicy, policyIn } from "./shared-steps";

const amendmentSchema = z.strictObject({ amountCents: z.number().int().positive() });

export const payableIn = (state: RunState) =>
  payableAmount(claimIn(state), policyIn(state), resultOf(state, "review-lines", estimateReviewer.output).held).payableCents;

const amountIn = (state: RunState) => amendmentSchema.safeParse(state.amendments).data?.amountCents ?? payableIn(state);

const paymentArgs = (state: RunState) => ({
  claimId: state.claimId,
  amountCents: amountIn(state),
  reason: "Repair estimate, lines not in question, less the deductible",
});

export const estimateReview: Workflow = {
  id: "estimate-review",
  version: 1,
  title: "Repair estimate review",
  purpose: "Holds back lines that need a second look and pays the rest. Large payments wait for a person.",
  allowedTools: ["look_up_claim", "look_up_policy", "issue_payment"],
  dailyBudgetNanos: fromDollars(0.1),
  maxAttempts: 4,
  first: "look-up-claim",
  steps: [
    lookUpClaim("look-up-policy"),
    lookUpPolicy("review-lines"),
    aiStep({
      id: "review-lines",
      task: estimateReviewer,
      input: (state) => {
        const { cause, notice, estimate } = claimIn(state);
        return { cause, notice, lines: estimate?.lines ?? [] };
      },
      next: "choose-payment",
    }),
    {
      id: "choose-payment",
      title: "Work out the payment",
      kind: "condition",
      branches: [
        { label: "Nothing to pay", when: (state) => payableIn(state) === 0, next: "nothing-to-pay" },
        {
          label: "Needs approval",
          when: (state) => needsApproval("issue_payment", paymentArgs(state)) !== null,
          next: "approve-payment",
        },
        { label: "Within the limit", next: "issue-payment" },
      ],
    },
    { id: "approve-payment", title: "Approve the payment", kind: "approval", guards: "issue-payment", next: "issue-payment" },
    {
      id: "issue-payment",
      title: "Pay the claim",
      kind: "tool",
      tool: "issue_payment",
      args: paymentArgs,
      output: paymentSchema,
      next: "paid",
    },
    { id: "paid", title: "Paid", kind: "end", needsPerson: false },
    { id: "nothing-to-pay", title: "Below the deductible, nothing to pay", kind: "end", needsPerson: true },
  ],
  amendments: {
    schema: amendmentSchema,
    check(state, { amountCents }) {
      const most = payableIn(state);
      return Number(amountCents) > most ? `The most this estimate allows is ${formatCents(most)}.` : null;
    },
  },
};
