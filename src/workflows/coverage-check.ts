import { fromDollars } from "@/lib/pricing";
import type { RunState } from "@/lib/types";
import { coverageReader } from "@/prompts/tasks/coverage-reader";
import { aiStep, resultOf, type Workflow } from "./definition";
import { claimIn, lookUpClaim, lookUpPolicy, policyIn } from "./shared-steps";

const readingIn = (state: RunState) => resultOf(state, "read-coverage", coverageReader.output).reading;

export const coverageCheck: Workflow = {
  id: "coverage-check",
  version: 1,
  title: "Coverage check",
  purpose: "Finds the policy clause that fits the damage. It can clear a claim, and never turns one down.",
  allowedTools: ["look_up_claim", "look_up_policy"],
  dailyBudgetNanos: fromDollars(0.25),
  maxAttempts: 3,
  first: "look-up-claim",
  steps: [
    lookUpClaim("look-up-policy"),
    lookUpPolicy("read-coverage"),
    aiStep({
      id: "read-coverage",
      task: coverageReader,
      input: (state) => {
        const { notice, cause } = claimIn(state);
        return { notice, cause, clauses: policyIn(state).clauses };
      },
      next: "choose-route",
    }),
    {
      id: "choose-route",
      title: "Choose the route",
      kind: "condition",
      branches: [
        { label: "Covered", when: (state) => readingIn(state) === "covered", next: "estimate-desk" },
        { label: "Unclear", when: (state) => readingIn(state) === "unclear", next: "questions" },
        { label: "Looks excluded", next: "adjuster" },
      ],
    },
    { id: "estimate-desk", title: "Covered, ready for the estimate", kind: "end", needsPerson: false },
    { id: "questions", title: "Questions for the customer", kind: "end", needsPerson: true },
    { id: "adjuster", title: "Looks excluded, an adjuster decides", kind: "end", needsPerson: true },
  ],
};
