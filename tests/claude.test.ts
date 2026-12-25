import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { claudeProvider } from "@/ai/claude";
import { PermanentError, RetryableError } from "@/engine/errors";
import { letterWriter } from "@/prompts/tasks/letter-writer";

const request = { promptId: "letter-writer", promptVersion: 2, model: "claude-opus-5-6", system: "Write", input: "{}", output: letterWriter.output, maxOutputTokens: 100, subject: "x" } as const;

/** The real SDK with a pretend network, so the request and the error classes are the real ones. */
function providerThatGets(status: number, body: unknown, headers: Record<string, string> = {}) {
  const sent: Record<string, unknown>[] = [];
  const client = new Anthropic({
    apiKey: "test",
    maxRetries: 0,
    fetch: async (_url, init) => {
      sent.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
    },
  });
  return { provider: claudeProvider(client), sent };
}
const reply = (text: string, stop_reason = "end_turn") => ({ id: "m", type: "message", role: "assistant", model: "claude-opus-5-6", content: [{ type: "text", text }], stop_reason, usage: { input_tokens: 10, output_tokens: 20 } });

describe("the live model", () => {
  it("is asked for the agreed shape, and its usage is kept", async () => {
    const { provider, sent } = providerThatGets(200, reply('{"subject":"Hi","body":"Text"}'));
    expect(await provider.ask(request)).toMatchObject({ output: { subject: "Hi" }, source: "live", usage: { inputTokens: 10, outputTokens: 20, cacheReadTokens: 0 } });
    expect(sent[0]).toMatchObject({ model: "claude-opus-5-6", max_tokens: 100, output_config: { format: { type: "json_schema" } } });
  });
  it("returns no output, but the bill, for a refused or cut-off reply", async () => {
    for (const reason of ["refusal", "max_tokens", "schema_enforcement_failed"]) {
      const { provider } = providerThatGets(200, reply('{"subject":"Hi","body":"Text"}', reason));
      expect(await provider.ask(request)).toMatchObject({ output: null, usage: { outputTokens: 20 } });
    }
  });
  it("is worth another try when busy, and not when the request is wrong", async () => {
    const busy = await providerThatGets(429, {}, { "retry-after": "7" }).provider.ask(request).catch((error) => error);
    expect(busy).toBeInstanceOf(RetryableError);
    expect(busy.retryAfterMs).toBe(7000);
    await expect(providerThatGets(529, {}).provider.ask(request)).rejects.toBeInstanceOf(RetryableError);
    for (const status of [400, 401, 403]) await expect(providerThatGets(status, {}).provider.ask(request)).rejects.toBeInstanceOf(PermanentError);
  });
});
