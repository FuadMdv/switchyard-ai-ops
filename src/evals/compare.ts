import type { CaseResult, EvalRun } from "@/lib/types";

function median(values: number[]) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

export function summarize({ results }: Pick<EvalRun, "results">) {
  const total = results.length;
  const passed = results.filter((result) => result.passed).length;
  return {
    total,
    passed,
    passRate: total ? passed / total : 0,
    costNanos: results.reduce((sum, result) => sum + result.costNanos, 0),
    medianLatencyMs: median(results.map(({ latencyMs }) => latencyMs)),
  };
}

export type CaseChange = "same_pass" | "same_fail" | "regressed" | "fixed" | "not_compared";

function changeOf(before: CaseResult | undefined, after: CaseResult | undefined): CaseChange {
  if (!before || !after) return "not_compared";
  if (before.passed === after.passed) return after.passed ? "same_pass" : "same_fail";
  return after.passed ? "fixed" : "regressed";
}

/** Case by case, what changes when `after` replaces `before`. */
export function compareEvals(before: EvalRun, after: EvalRun) {
  const ids = new Set([...before.results, ...after.results].map(({ caseId }) => caseId));
  return {
    before: summarize(before),
    after: summarize(after),
    cases: [...ids].map((caseId) => {
      const old = before.results.find((result) => result.caseId === caseId);
      const fresh = after.results.find((result) => result.caseId === caseId);
      return { caseId, before: old ?? null, after: fresh ?? null, change: changeOf(old, fresh) };
    }),
  };
}
