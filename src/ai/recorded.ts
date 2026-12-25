import { PermanentError } from "@/engine/errors";
import type { ModelId, PromptId } from "@/lib/types";
import type { ModelProvider, ModelRequest } from "./model-provider";

/**
 * Answers saved in the repo, so the whole platform runs without a key. They were written by hand, not captured from
 * the API: they exercise our code and say nothing about how well a model does.
 */
export type Recordings = Record<PromptId, PromptRecordings>;
export type PromptRecordings = {
  /** Prompt versions that have recorded answers. */
  versions: number[];
  /** By claim or eval case. */
  answers: Record<string, unknown>;
  /** Answers that differ for one version, one model or both: "3", "claude-haiku-5-5", "3/claude-haiku-5-5". */
  variants?: Record<string, Record<string, unknown>>;
};

/** Rough stand-ins, used only for recorded answers. `thinking` tokens are billed as output. */
const CHARACTERS_PER_TOKEN = 3.5;
const PACE: Record<ModelId, { thinking: number; firstTokenMs: number; msPerToken: number }> = {
  "claude-opus-5-6": { thinking: 420, firstTokenMs: 1400, msPerToken: 14 },
  "claude-sonnet-5-6": { thinking: 300, firstTokenMs: 900, msPerToken: 9 },
  "claude-haiku-5-5": { thinking: 180, firstTokenMs: 450, msPerToken: 5 },
};

const tokensIn = (text: string) => Math.ceil(text.length / CHARACTERS_PER_TOKEN);

function findAnswer({ promptId, promptVersion, model, subject }: ModelRequest, recordings: Recordings) {
  const { versions, answers, variants = {} } = recordings[promptId];
  if (!versions.includes(promptVersion) || !(subject in answers)) {
    throw new PermanentError(`There is no recorded answer for ${subject} with ${promptId} v${promptVersion}. Claude is off right now.`);
  }
  for (const key of [`${promptVersion}/${model}`, `${promptVersion}`, model]) {
    if (variants[key] && subject in variants[key]) return variants[key][subject];
  }
  return answers[subject];
}

export function recordedProvider(recordings: Recordings): ModelProvider {
  return {
    source: "recorded",
    async ask(request) {
      const output = structuredClone(findAnswer(request, recordings));
      const { thinking, firstTokenMs, msPerToken } = PACE[request.model];
      const outputTokens = tokensIn(JSON.stringify(output)) + thinking;
      const usage = {
        inputTokens: tokensIn(request.system + request.input),
        outputTokens,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
      };
      return { output, usage, latencyMs: firstTokenMs + outputTokens * msPerToken, source: "recorded" };
    },
  };
}
