import type { EvalRun, PromptPin } from "@/lib/types";
import { compareEvals } from "./compare";

type PromotionRequest = {
  candidate: PromptPin & { checksum: string };
  inUse: PromptPin | null;
  evalRuns: EvalRun[];
  /** Of the questions as they are today. */
  datasetChecksum: string;
  criticalCases: string[];
};

export const samePin = (a: PromptPin, b: PromptPin) => a.version === b.version && a.model === b.model;
const describe = ({ version, model }: PromptPin) => `Version ${version} on ${model}`;

/** Newest result for this version and model on today's questions. */
export const currentEval = (evalRuns: EvalRun[], { version, model }: PromptPin, datasetChecksum: string) =>
  evalRuns.filter((run) => run.promptVersion === version && run.model === model && run.datasetChecksum === datasetChecksum).at(-1) ?? null;

/**
 * Reasons why a version may not go live. An empty list means it may. A better average does not excuse a new failure:
 * any question that passes today must still pass.
 */
export function promotionBlockers({ candidate, inUse, evalRuns, datasetChecksum, criticalCases }: PromotionRequest): string[] {
  if (inUse && samePin(candidate, inUse)) return [`${describe(candidate)} is already in use`];
  const candidateEval = currentEval(evalRuns, candidate, datasetChecksum);
  if (!candidateEval) return [`${describe(candidate)} has no eval on today's questions`];
  if (candidateEval.promptChecksum !== candidate.checksum) return ["The prompt text is not the text that was tested"];

  const blockers: string[] = [];
  const failedCritical = candidateEval.results.filter(({ caseId, passed }) => !passed && criticalCases.includes(caseId));
  if (failedCritical.length) blockers.push(`Fails critical cases: ${failedCritical.map(({ caseId }) => caseId).join(", ")}`);

  if (inUse) {
    const inUseEval = currentEval(evalRuns, inUse, datasetChecksum);
    if (!inUseEval) return [...blockers, `${describe(inUse)} is in use and has no eval on today's questions to compare with`];
    const regressed = compareEvals(inUseEval, candidateEval).cases.filter(({ change }) => change === "regressed");
    if (regressed.length) blockers.push(`Fails cases that pass today: ${regressed.map(({ caseId }) => caseId).join(", ")}`);
  }
  return blockers;
}
