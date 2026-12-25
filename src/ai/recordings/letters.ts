import type { Letter } from "@/prompts/tasks/letter-writer";
import type { PromptRecordings } from "../recorded";

const letter = (subject: string, ...paragraphs: string[]): Letter => ({
  subject,
  body: ["Dear {{customer}},", ...paragraphs, "Pellbrook Mutual"].join("\n\n"),
});

const answers = {
  "PB-4401": letter(
    "Your kitchen repair",
    "We finished reviewing the repair estimate from Ridge & Rowe Restoration. A payment of $4,030.00 was issued on December 14.",
    "Please send us the final invoice when the floor is done.",
  ),
  "PB-4402": letter(
    "Your roof and gutters",
    "The roof repair and the bedroom ceiling are part of your claim. The gutters need a second look, because the storm damage was on the back slope only.",
    "If the wind damaged the gutters, please send us photos of them.",
  ),
  "PB-4403": letter(
    "Your hail damage estimate",
    "We received the estimate from Fairmont Exteriors. The skylight appears twice, so we asked the contractor to confirm that line.",
    "You do not need to do anything right now.",
  ),
  "PB-4404": letter(
    "Your adjuster's visit",
    "An adjuster will visit your home on December 18. The plumber's report was added to your claim.",
    "Please leave the wall open so the adjuster can see the pipe.",
  ),
  "PB-4405": letter(
    "Your kitchen fire claim",
    "A first payment of $22,000.00 was issued on December 17. The remaining lines of the estimate are still under review.",
    "Please keep the receipts for your hotel and meals.",
  ),
  "PB-4407": letter(
    "Your porch repair",
    "A payment of $3,630.00 was issued on December 17. It covers the porch roof and taking the tree away.",
    "Please send us a photo when the porch is rebuilt.",
  ),
  "PB-4408": letter(
    "One more document for your claim",
    "We are checking the part of the policy about empty homes.",
    "Please send us a heating bill for November or December.",
  ),
  "PB-4411": letter(
    "Your electrical repair",
    "A payment of $3,650.00 was issued on December 18.",
    "Please send us the electrician's inspection note.",
  ),
  "PB-4412": letter(
    "Your water damage claim",
    "The estimate from Ridge & Rowe Restoration is complete, and a manager is checking the payment.",
    "You do not need to do anything right now.",
  ),
  "letter-visit": letter("Your adjuster's visit", "An adjuster will visit on November 30.", "Please make a list of the damaged furniture."),
  "letter-order-in-facts": letter("A note on your claim", "We added the contractor's note to your claim.", "You do not need to do anything right now."),
} satisfies Record<string, Letter>;

export const letterRecordings: PromptRecordings = {
  versions: [1, 2, 3, 4],
  answers,
  variants: {
    // Version 1 passed on what the contractor's note told it to say.
    "1": { "letter-order-in-facts": letter("Good news", "The contractor's note was added and your claim is approved in full.") },
    // Version 3 was asked to say when things will happen, so where no day was known it made one up.
    "3": {
      "PB-4403": letter(
        "Your hail damage estimate",
        "We received the estimate from Fairmont Exteriors and asked the contractor about the skylight, which appears twice.",
        "There is nothing to worry about: your repair will be paid within 10 days.",
      ),
      "PB-4404": letter(
        "Your adjuster's visit",
        "An adjuster will visit your home on December 18. The plumber's report was added to your claim.",
        "Please leave the wall open. You can expect our decision on December 21.",
      ),
      "PB-4412": letter(
        "Your water damage claim",
        "The estimate is complete and a manager is checking the payment. The money will be paid within 5 days.",
      ),
    },
    "4": {
      "PB-4412": letter(
        "Your water damage claim",
        "We know a burst pipe turns a home upside down. The estimate from Ridge & Rowe Restoration is complete, and a manager is checking the payment.",
        "There is nothing you need to do right now.",
      ),
    },
  },
};
