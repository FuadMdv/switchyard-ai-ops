import { z } from "zod";
import type { Clause } from "@/mcp/company-schemas";
import type { PromptTask } from "../task";

export type CoverageInput = { notice: string; cause: string | null; clauses: Clause[] };

const output = z.object({
  reading: z.enum(["covered", "excluded", "unclear"]),
  clauseId: z.string().nullable(),
  /** Words copied from that clause. */
  quote: z.string().nullable(),
  reason: z.string(),
  questions: z.array(z.string()),
});
export type CoverageReading = z.infer<typeof output>;

export const coverageReader: PromptTask<CoverageInput, CoverageReading> = {
  promptId: "coverage-reader",
  title: "Match the damage to the policy",
  output,
  maxOutputTokens: 3_000,
  problems({ reading, clauseId, quote, questions }, { clauses }) {
    const clause = clauses.find(({ id }) => id === clauseId);
    if (clauseId && !clause) return [`Clause ${clauseId} is not in the policy`];
    const problems: string[] = [];
    if (reading !== "unclear" && !clause) problems.push("The reading names no clause");
    if (clause && !(quote && clause.text.includes(quote))) problems.push("The quote is not in the clause");
    if (reading === "covered" && clause && clause.kind !== "covers") problems.push("The clause does not grant coverage");
    if (reading === "excluded" && clause && clause.kind !== "excludes") problems.push("The clause does not exclude anything");
    if (reading === "unclear" && questions.length === 0) problems.push("An unclear reading needs a question");
    return problems;
  },
};
