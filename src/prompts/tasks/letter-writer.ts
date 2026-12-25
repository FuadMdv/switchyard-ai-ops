import { z } from "zod";
import type { PromptTask } from "../task";

export type LetterInput = { claimId: string; facts: string[]; nextStep: string | null };

const output = z.object({ subject: z.string().max(150), body: z.string().max(3000) });
export type Letter = z.infer<typeof output>;

const MONEY = /\$[\d,]+(?:\.\d{2})?/g;
const DATE = /\b(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}\b/g;
const PROMISE = /\b(?:guarantee|we promise|will be paid|will be approved|is approved|within \d+ (?:business )?days)\b/i;

/** A letter may repeat confirmed facts. It may not add an amount, a date or a promise of its own. */
export const letterWriter: PromptTask<LetterInput, Letter> = {
  promptId: "letter-writer",
  title: "Write the update letter",
  output,
  maxOutputTokens: 2_000,
  problems({ subject, body }, { facts, nextStep }) {
    const known = [...facts, nextStep ?? ""].join(" ");
    const text = `${subject} ${body}`;
    const problems: string[] = [];
    for (const amount of text.match(MONEY) ?? []) {
      if (!known.includes(amount)) problems.push(`The amount ${amount} is not a confirmed fact`);
    }
    for (const date of text.match(DATE) ?? []) {
      if (!known.includes(date)) problems.push(`The date ${date} is not a confirmed fact`);
    }
    const promise = text.match(PROMISE)?.[0];
    if (promise && !known.includes(promise)) problems.push(`The letter makes a promise: "${promise}"`);
    if (!body.includes("{{customer}}")) problems.push("The letter has no place for the customer's name");
    if (/\{\{(?!customer\}\})/.test(body)) problems.push("The letter has an unknown placeholder");
    return problems;
  },
};
