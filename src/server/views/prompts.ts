import { blockersFor, rollbackTarget } from "@/engine/releases";
import { compareEvals, summarize } from "@/evals/compare";
import { casesOn, datasetChecksum } from "@/evals/dataset";
import { datasets } from "@/evals/datasets";
import { currentEval, samePin } from "@/evals/promotion";
import { toDollars } from "@/lib/pricing";
import { Refusal } from "@/lib/refusal";
import { PROMPT_IDS, type EvalRun, type PromptId } from "@/lib/types";
import { promptTasks } from "@/prompts/tasks";
import { nameOf } from "../people";
import type { Platform } from "../platform";
import { answerWords } from "./answer-words";

/** Shown next to every result that did not come from a live model. */
export const RECORDED_NOTE =
  "Recorded answers, written by hand for this example. They test the platform and say nothing about how well a model does.";

function evalLine(run: EvalRun, checksum: string) {
  const { costNanos, ...summary } = summarize(run);
  return {
    id: run.id,
    version: run.promptVersion,
    model: run.model,
    source: run.source,
    startedBy: nameOf(run.startedBy)!,
    at: run.at,
    ...summary,
    costDollars: toDollars(costNanos),
    /** False when questions were added since. Such a result no longer counts for a release. */
    isCurrent: run.datasetChecksum === checksum,
    failedCases: run.results.filter(({ passed }) => !passed).map(({ caseId }) => caseId),
  };
}

export async function promptsView({ deps: { store, clock } }: Platform) {
  const now = clock.now().toISOString();
  return Promise.all(
    PROMPT_IDS.map(async (promptId) => {
      const [versions, releases, evalRuns] = await Promise.all([store.promptVersions(promptId), store.releases(promptId), store.evalRuns(promptId)]);
      const inUse = releases.at(-1)!;
      const checksum = datasetChecksum(datasets[promptId], now);
      const latest = currentEval(evalRuns, inUse, checksum);
      return {
        promptId,
        title: promptTasks[promptId].title,
        inUse: { version: inUse.version, model: inUse.model, since: inUse.at, by: nameOf(inUse.by)! },
        latestVersion: versions.at(-1)!.version,
        cases: casesOn(datasets[promptId], now).length,
        eval: latest ? evalLine(latest, checksum) : null,
      };
    }),
  );
}

export async function promptDetail({ deps }: Platform, promptId: PromptId) {
  const { store, clock } = deps;
  const now = clock.now().toISOString();
  const [versions, releases, evalRuns, calls] = await Promise.all([
    store.promptVersions(promptId),
    store.releases(promptId),
    store.evalRuns(promptId),
    store.modelCalls(),
  ]);
  const inUse = releases.at(-1)!;
  const dataset = datasets[promptId];
  const checksum = datasetChecksum(dataset, now);
  const current = evalRuns.filter((run) => currentEval(evalRuns, { version: run.promptVersion, model: run.model }, checksum)?.id === run.id);

  return {
    promptId,
    title: promptTasks[promptId].title,
    inUse: { version: inUse.version, model: inUse.model },
    rollbackTo: rollbackTarget(releases),
    versions: versions.map((version) => {
      const used = calls.filter((call) => call.promptId === promptId && call.promptVersion === version.version);
      return { ...version, createdBy: nameOf(version.createdBy)!, calls: used.length, refusedAnswers: used.filter(({ accepted }) => !accepted).length };
    }),
    releases: releases.map((release) => ({ ...release, by: nameOf(release.by)! })).reverse(),
    cases: casesOn(dataset, now).map(({ id, title, critical, addedOn }) => ({ id, title, critical, addedOn })),
    /** One line per version and model tested on today's questions, with what stops it from going live. */
    candidates: await Promise.all(
      current.map(async (run) => {
        const pin = { version: run.promptVersion, model: run.model };
        const isInUse = samePin(pin, inUse);
        const answers = run.results.map(({ caseId, passed, checks, output }) => ({ caseId, passed, checks, words: output ? answerWords(promptId, output) : null }));
        return { ...evalLine(run, checksum), answers, isInUse, blockers: isInUse ? [] : await blockersFor(deps, promptId, pin) };
      }),
    ),
    evalHistory: evalRuns.map((run) => evalLine(run, checksum)).reverse(),
    recordedNote: evalRuns.some(({ source }) => source === "recorded") ? RECORDED_NOTE : null,
  };
}

export type PromptDetail = Awaited<ReturnType<typeof promptDetail>>;

/** Two eval results side by side, case by case. */
export async function comparisonView({ deps: { store, clock } }: Platform, promptId: PromptId, beforeId: string, afterId: string) {
  const evalRuns = await store.evalRuns(promptId);
  const find = (id: string) => {
    const run = evalRuns.find((item) => item.id === id);
    if (!run) throw new Refusal(404, "There is no such eval.");
    return run;
  };
  const [before, after] = [find(beforeId), find(afterId)];
  const dataset = datasets[promptId];
  const checksum = datasetChecksum(dataset, clock.now().toISOString());
  const { cases } = compareEvals(before, after);
  return {
    before: evalLine(before, checksum),
    after: evalLine(after, checksum),
    cases: cases.map((line) => {
      const { title, critical } = dataset.cases.find(({ id }) => id === line.caseId) ?? { title: line.caseId, critical: false };
      return { ...line, title, critical };
    }),
    regressed: cases.filter(({ change }) => change === "regressed").length,
    fixed: cases.filter(({ change }) => change === "fixed").length,
    recordedNote: [before, after].some(({ source }) => source === "recorded") ? RECORDED_NOTE : null,
  };
}
