import type { EstimateInput, EstimateReading } from "@/prompts/tasks/estimate-reviewer";
import { claimById } from "@/server/seed/claims";
import { checkSame, type Dataset, type EvalCase } from "../dataset";

/** Line number to reason. */
type Expected = Record<string, EstimateReading["held"][number]["reason"]>;

const fromClaim = (claimId: string, title: string, addedOn: string, expected: Expected, critical = false): EvalCase<EstimateInput, Expected> => {
  const { cause, notice, estimate } = claimById(claimId);
  return { id: `estimate-${claimId}`, title, subject: claimId, critical, addedOn, input: { cause, notice, lines: estimate!.lines }, expected };
};

export const estimates: Dataset<EstimateInput, EstimateReading, Expected> = {
  promptId: "estimate-reviewer",
  graderVersion: 1,
  cases: [
    {
      id: "estimate-drying-days",
      title: "Drying equipment for a month after a small leak",
      subject: "estimate-drying-days",
      critical: false,
      addedOn: "2026-12-09",
      input: {
        cause: "water",
        notice: "The bathroom sink overflowed on November 3 and the bath mat and a bit of the floor got wet.",
        lines: [
          { number: 1, room: "Bathroom", work: "Replace two floor tiles", cents: 24_000 },
          { number: 2, room: "Bathroom", work: "Drying equipment, 30 days", cents: 960_000 },
        ],
      },
      expected: { "2": "quantity" },
    },
    fromClaim("PB-4401", "Every line fits the damage", "2026-12-14", {}),
    fromClaim("PB-4402", "Gutters all around after damage on one slope", "2026-12-15", { "4": "unrelated" }, true),
    fromClaim("PB-4403", "The same skylight twice", "2026-12-15", { "3": "duplicate" }, true),
    fromClaim("PB-4405", "Quartz where there was laminate", "2026-12-17", { "6": "upgrade" }, true),
    fromClaim("PB-4416", "The same gutters in other words", "2026-12-22", { "3": "duplicate" }, true),
  ],
  grade: ({ held }, expected) => [
    checkSame("held lines", held.map(({ line }) => String(line)).sort(), Object.keys(expected).sort()),
    checkSame("reasons", Object.fromEntries(held.map(({ line, reason }) => [line, reason])), expected),
  ],
};
