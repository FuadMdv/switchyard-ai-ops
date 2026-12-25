import type { ModelId, Usage } from "./types";

/** Billionths of a dollar per token. One dollar per million tokens is 1,000. */
type Rates = { input: number; cacheWrite: number; cacheRead: number; output: number };
type ModelPrice = { rates: Rates; long?: { overInputTokens: number; rates: Rates } };
type PriceList = { appliesFrom: string; checkedOn: string; source: string; models: Record<ModelId, ModelPrice> };

const dollarsPerMillion = (input: number, cacheWrite: number, cacheRead: number, output: number): Rates => ({
  input: Math.round(input * 1000),
  cacheWrite: Math.round(cacheWrite * 1000),
  cacheRead: Math.round(cacheRead * 1000),
  output: Math.round(output * 1000),
});

/**
 * Add a new list when prices change and keep the old ones: past calls must keep their price.
 * The official page gives no start date, so the first list covers all the example data.
 * Cache writes are the 5-minute kind.
 */
export const PRICE_LISTS: PriceList[] = [
  {
    appliesFrom: "2026-12-01",
    checkedOn: "2026-12-23",
    source: "https://platform.claude.com/docs/en/about-claude/pricing",
    models: {
      "claude-opus-5-6": { rates: dollarsPerMillion(4, 5, 0.2, 20) },
      "claude-sonnet-5-6": { rates: dollarsPerMillion(2, 2.5, 0.1, 10) },
      "claude-haiku-5-5": {
        rates: dollarsPerMillion(0.1, 0.125, 0.01, 0.5),
        long: { overInputTokens: 100_000, rates: dollarsPerMillion(0.5, 0.625, 0.05, 2.5) },
      },
    },
  },
];

export function priceListOn(day: string) {
  const list = PRICE_LISTS.filter(({ appliesFrom }) => appliesFrom <= day).at(-1);
  if (!list) throw new Error(`No price list for ${day}`);
  return list;
}

export function costNanos(model: ModelId, usage: Usage, day: string) {
  const { rates, long } = priceListOn(day).models[model];
  const promptTokens = usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
  const applied = long && promptTokens > long.overInputTokens ? long.rates : rates;
  return (
    usage.inputTokens * applied.input +
    usage.cacheWriteTokens * applied.cacheWrite +
    usage.cacheReadTokens * applied.cacheRead +
    usage.outputTokens * applied.output
  );
}

/**
 * The most a call can cost, worked out before it is made. English is about 3.5 characters a token;
 * two is a deliberate overestimate, and the answer is counted at its full allowed length.
 */
export function highestCostNanos(model: ModelId, promptCharacters: number, maxOutputTokens: number, day: string) {
  const inputTokens = Math.ceil(promptCharacters / 2) + 500;
  return costNanos(model, { inputTokens, outputTokens: maxOutputTokens, cacheReadTokens: 0, cacheWriteTokens: 0 }, day);
}

export const toDollars = (nanos: number) => nanos / 1_000_000_000;
export const fromDollars = (dollars: number) => Math.round(dollars * 1_000_000_000);
