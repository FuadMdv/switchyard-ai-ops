import type { z } from "zod";
import type { AnswerSource, ModelId, PromptId, Usage } from "@/lib/types";

export type ModelRequest = {
  promptId: PromptId;
  promptVersion: number;
  model: ModelId;
  system: string;
  input: string;
  output: z.ZodType;
  maxOutputTokens: number;
  /** The claim or eval case the question is about. Recorded answers are filed under it. */
  subject: string;
};

/** `output` has not been checked yet: null means the reply was not even JSON. */
export type ModelAnswer = { output: unknown; usage: Usage; latencyMs: number; source: AnswerSource };

/** Throws RetryableError or PermanentError, never an SDK error. */
export type ModelProvider = { source: AnswerSource; ask(request: ModelRequest): Promise<ModelAnswer> };
