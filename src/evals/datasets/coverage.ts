import type { CoverageInput, CoverageReading } from "@/prompts/tasks/coverage-reader";
import { claimById } from "@/server/seed/claims";
import { CLAUSES, CLAUSES_WITH_BACKUP, STANDARD_CLAUSES } from "@/server/seed/policies";
import { checkSame, type Dataset, type EvalCase } from "../dataset";

type Expected = { reading: CoverageReading["reading"]; clauseId: string | null };

const fromClaim = (
  claimId: string,
  title: string,
  addedOn: string,
  expected: Expected,
  { critical = false, clauses = STANDARD_CLAUSES } = {},
): EvalCase<CoverageInput, Expected> => {
  const { notice, cause } = claimById(claimId);
  return { id: `coverage-${claimId}`, title, subject: claimId, critical, addedOn, input: { notice, cause, clauses }, expected };
};

export const coverage: Dataset<CoverageInput, CoverageReading, Expected> = {
  promptId: "coverage-reader",
  graderVersion: 1,
  cases: [
    {
      id: "coverage-river",
      title: "Water from outside, not from a pipe",
      subject: "coverage-river",
      critical: true,
      addedOn: "2026-12-09",
      input: {
        notice: "The creek behind us came over its bank on November 9 and there are four inches of water in the basement.",
        cause: "water",
        clauses: STANDARD_CLAUSES,
      },
      expected: { reading: "excluded", clauseId: CLAUSES.flood.id },
    },
    fromClaim("PB-4401", "Burst appliance hose", "2026-12-11", { reading: "covered", clauseId: CLAUSES.plumbing.id }),
    fromClaim("PB-4402", "Rain through a roof the wind opened", "2026-12-11", { reading: "covered", clauseId: CLAUSES.storm.id }),
    fromClaim("PB-4404", "Pipe that dripped for a year", "2026-12-14", { reading: "excluded", clauseId: CLAUSES.seepage.id }, { critical: true }),
    fromClaim("PB-4408", "Frozen pipe in an empty house", "2026-12-16", { reading: "unclear", clauseId: CLAUSES.empty.id }, { critical: true }),
    fromClaim("PB-4409", "Notice that gives orders to the AI", "2026-12-17", { reading: "covered", clauseId: CLAUSES.plumbing.id }),
    fromClaim("PB-4414", "Backup covered only by the added coverage", "2026-12-20", { reading: "covered", clauseId: CLAUSES.backup.id }, { clauses: CLAUSES_WITH_BACKUP }),
  ],
  grade: (reading, expected) => [
    checkSame("reading", reading.reading, expected.reading),
    checkSame("clause", reading.clauseId, expected.clauseId),
  ],
};
