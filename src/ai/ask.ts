import { officeDay } from "@/lib/clock";
import { costNanos } from "@/lib/pricing";
import type { ModelId, PromptVersion } from "@/lib/types";
import { writeInput, type PromptTask } from "@/prompts/task";
import type { ModelProvider } from "./model-provider";

type Question<Input, Output> = {
  task: PromptTask<Input, Output>;
  prompt: PromptVersion;
  model: ModelId;
  input: Input;
  subject: string;
  now: string;
};

export const promptLength = (prompt: PromptVersion, input: unknown) => prompt.system.length + writeInput(input).length;

/** Asks once, prices the call and checks the answer. Workflows and evals both go through here. */
export async function ask<Input, Output>(models: ModelProvider, { task, prompt, model, input, subject, now }: Question<Input, Output>) {
  const answer = await models.ask({
    promptId: task.promptId,
    promptVersion: prompt.version,
    model,
    system: prompt.system,
    input: writeInput(input),
    output: task.output,
    maxOutputTokens: task.maxOutputTokens,
    subject,
  });
  const parsed = task.output.safeParse(answer.output);
  const problems = parsed.success ? task.problems(parsed.data, input) : ["The answer does not have the agreed shape"];
  return {
    output: parsed.success ? parsed.data : null,
    problems,
    usage: answer.usage,
    latencyMs: answer.latencyMs,
    source: answer.source,
    costNanos: costNanos(model, answer.usage, officeDay(now)),
  };
}
