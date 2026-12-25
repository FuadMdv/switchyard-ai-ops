import { z } from "zod";
import type { EstimateLine } from "@/mcp/company-schemas";
import type { PromptTask } from "../task";

export type EstimateInput = { cause: string | null; notice: string; lines: EstimateLine[] };

const output = z.object({
  /** Lines a person should look at before they are paid. The model never writes an amount. */
  held: z.array(
    z.object({
      line: z.number().int(),
      reason: z.enum(["duplicate", "unrelated", "upgrade", "quantity"]),
      note: z.string(),
    }),
  ),
  summary: z.string(),
});
export type EstimateReading = z.infer<typeof output>;

export const estimateReviewer: PromptTask<EstimateInput, EstimateReading> = {
  promptId: "estimate-reviewer",
  title: "Review the repair estimate",
  output,
  maxOutputTokens: 3_500,
  problems({ held }, { lines }) {
    const problems: string[] = [];
    const numbers = held.map(({ line }) => line);
    for (const number of numbers) {
      if (!lines.some((line) => line.number === number)) problems.push(`The estimate has no line ${number}`);
    }
    if (new Set(numbers).size !== numbers.length) problems.push("A line is held twice");
    return problems;
  },
};
