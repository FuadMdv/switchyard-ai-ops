import { fromDollars } from "@/lib/pricing";
import type { RunState } from "@/lib/types";
import { noticeReader } from "@/prompts/tasks/notice-reader";
import { aiStep, resultOf, type Workflow } from "./definition";
import { claimIn, lookUpClaim, lookUpPolicy, policyIn } from "./shared-steps";

const readingIn = (state: RunState) => resultOf(state, "read-notice", noticeReader.output);

function wasInForce(state: RunState) {
  const { lossDate } = readingIn(state);
  const { startsOn, endsOn } = policyIn(state);
  return lossDate !== null && lossDate >= startsOn && lossDate <= endsOn;
}

export const claimIntake: Workflow = {
  id: "claim-intake",
  version: 1,
  title: "Claim intake",
  purpose: "Reads a new notice, checks that the policy was in force and sends the claim to the right desk.",
  allowedTools: ["look_up_claim", "look_up_policy"],
  dailyBudgetNanos: fromDollars(0.15),
  maxAttempts: 3,
  first: "look-up-claim",
  steps: [
    lookUpClaim("read-notice"),
    aiStep({
      id: "read-notice",
      task: noticeReader,
      input: (state) => {
        const { receivedOn, notice } = claimIn(state);
        return { receivedOn, notice };
      },
      next: "look-up-policy",
    }),
    lookUpPolicy("choose-desk"),
    {
      id: "choose-desk",
      title: "Choose the desk",
      kind: "condition",
      branches: [
        // An emergency comes first even when facts are missing: someone has to call tonight.
        { label: "Emergency", when: (state) => readingIn(state).emergency, next: "urgent-desk" },
        { label: "No loss date", when: (state) => readingIn(state).lossDate === null, next: "ask-customer" },
        { label: "Policy in force", when: wasInForce, next: "coverage-desk" },
        { label: "Policy not in force", next: "policy-desk" },
      ],
    },
    { id: "urgent-desk", title: "Sent to the urgent desk", kind: "end", needsPerson: true },
    { id: "ask-customer", title: "Loss date needed from the customer", kind: "end", needsPerson: true },
    { id: "coverage-desk", title: "Ready for the coverage check", kind: "end", needsPerson: false },
    { id: "policy-desk", title: "Policy not in force, a person decides", kind: "end", needsPerson: true },
  ],
};
