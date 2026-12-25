import type { z } from "zod";
import type { PromptId } from "@/lib/types";

/**
 * One job for the model, the same in a workflow and in an eval: what goes in, what must come out, and which rules the
 * code checks afterwards. `problems` lists what is wrong with an answer; an answer with problems is never used.
 */
export type PromptTask<Input, Output> = {
  promptId: PromptId;
  title: string;
  output: z.ZodType<Output>;
  problems(output: Output, input: Input): string[];
  maxOutputTokens: number;
};

/** The model reads this. Text from outside goes inside the JSON, so it cannot pass for an instruction from us. */
export const writeInput = (input: unknown) => `<data>\n${JSON.stringify(input, null, 1)}\n</data>`;
