import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { PermanentError, RetryableError } from "@/engine/errors";
import type { ModelProvider } from "./model-provider";

const TIMEOUT_MS = 120_000;

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Sorts SDK errors by whether another try can help. */
export function sortError(error: unknown) {
  if (error instanceof Anthropic.APIConnectionError) return new RetryableError("Claude could not be reached");
  if (error instanceof Anthropic.APIError) {
    const { status } = error;
    const isTemporary = status === 408 || status === 409 || status === 429 || (status ?? 0) >= 500;
    if (!isTemporary) return new PermanentError(`Claude refused the request (${status})`);
    const seconds = Number(error.headers?.get("retry-after"));
    return new RetryableError(`Claude is busy (${status})`, Number.isFinite(seconds) ? seconds * 1000 : 0);
  }
  return error;
}

/** Asks the real model. Uses ANTHROPIC_API_KEY. The queue does the retrying, so the SDK must not. */
export function claudeProvider(client = new Anthropic({ maxRetries: 0, timeout: TIMEOUT_MS })): ModelProvider {
  return {
    source: "live",
    async ask({ model, system, input, output, maxOutputTokens }) {
      const startedAt = performance.now();
      let message: Anthropic.Message;
      try {
        message = await client.messages.create({
          model,
          max_tokens: maxOutputTokens,
          system,
          messages: [{ role: "user", content: input }],
          output_config: { effort: "medium", format: zodOutputFormat(output) },
        });
      } catch (error) {
        throw sortError(error);
      }
      const text = message.content.map((block) => (block.type === "text" ? block.text : "")).join("");
      return {
        // A cut-off or refused reply was still paid for, so it goes back with its usage and an empty output.
        output: message.stop_reason === "end_turn" ? parseJson(text) : null,
        usage: {
          inputTokens: message.usage.input_tokens,
          outputTokens: message.usage.output_tokens,
          cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
          cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
        },
        latencyMs: Math.round(performance.now() - startedAt),
        source: "live",
      };
    },
  };
}
