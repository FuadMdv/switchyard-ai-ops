import { fromDollars } from "@/lib/pricing";
import { letterDraftSchema } from "@/mcp/company-schemas";
import { letterWriter } from "@/prompts/tasks/letter-writer";
import { aiStep, resultOf, type Workflow } from "./definition";
import { claimIn, lookUpClaim } from "./shared-steps";

export const customerUpdate: Workflow = {
  id: "customer-update",
  version: 1,
  title: "Customer update letter",
  purpose: "Writes a status letter from facts an adjuster has confirmed. It saves a draft and sends nothing.",
  allowedTools: ["look_up_claim", "draft_letter"],
  dailyBudgetNanos: fromDollars(0.15),
  maxAttempts: 3,
  first: "look-up-claim",
  steps: [
    lookUpClaim("anything-new"),
    {
      id: "anything-new",
      title: "Check for news",
      kind: "condition",
      branches: [
        { label: "Nothing confirmed yet", when: (state) => claimIn(state).updates.length === 0, next: "no-news" },
        { label: "There is news", next: "write-letter" },
      ],
    },
    aiStep({
      id: "write-letter",
      task: letterWriter,
      input: (state) => {
        const { claimId, updates, nextStep } = claimIn(state);
        return { claimId, facts: updates, nextStep };
      },
      next: "save-draft",
    }),
    {
      id: "save-draft",
      title: "Save the draft",
      kind: "tool",
      tool: "draft_letter",
      args: (state) => {
        const { subject, body } = resultOf(state, "write-letter", letterWriter.output);
        return { claimId: state.claimId, subject, body };
      },
      output: letterDraftSchema,
      next: "draft-saved",
    },
    { id: "draft-saved", title: "Draft saved, an adjuster sends it", kind: "end", needsPerson: true },
    { id: "no-news", title: "Nothing to tell the customer yet", kind: "end", needsPerson: false },
  ],
};
