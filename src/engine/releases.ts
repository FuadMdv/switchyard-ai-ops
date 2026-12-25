import type { ModelProvider } from "@/ai/model-provider";
import { casesOn, datasetChecksum } from "@/evals/dataset";
import { datasets } from "@/evals/datasets";
import { promotionBlockers, samePin } from "@/evals/promotion";
import { runEval } from "@/evals/run-eval";
import { Refusal } from "@/lib/refusal";
import type { Person, PromptId, PromptPin, Release } from "@/lib/types";
import { checksumOf } from "@/prompts/versions";
import type { EngineDeps } from "./deps";
import { PermanentError, RetryableError, StaleWriteError } from "./errors";

/** Prompt versions, evals and which version is live. */

async function findPrompt(deps: EngineDeps, promptId: PromptId, version: number) {
  const prompt = (await deps.store.promptVersions(promptId)).find((item) => item.version === version);
  if (!prompt) throw new Refusal(404, `There is no version ${version} of this prompt.`);
  return prompt;
}

export async function addPromptVersion(deps: EngineDeps, promptId: PromptId, person: Person, { system, note }: { system: string; note: string }) {
  const versions = await deps.store.promptVersions(promptId);
  if (versions.at(-1)?.system === system) throw new Refusal(422, "This text is the same as the latest version.");
  const version = (versions.at(-1)?.version ?? 0) + 1;
  const added = { promptId, version, system, note, createdBy: person.id, createdAt: deps.clock.now().toISOString(), checksum: checksumOf(promptId, version, system) };
  try {
    await deps.store.addPromptVersion(added);
  } catch (error) {
    if (error instanceof StaleWriteError) throw new Refusal(409, "Someone else just added a version. Reload and try again.");
    throw error;
  }
  return added;
}

export async function startEval(deps: EngineDeps, models: ModelProvider, promptId: PromptId, { version, model }: PromptPin, by: string) {
  const prompt = await findPrompt(deps, promptId, version);
  const request = { id: deps.newId("eval"), dataset: datasets[promptId], prompt, model, startedBy: by, at: deps.clock.now().toISOString() };
  try {
    const run = await runEval(models, request);
    await deps.store.addEvalRun(run);
    return run;
  } catch (error) {
    if (error instanceof PermanentError || error instanceof RetryableError) throw new Refusal(409, `The eval stopped and nothing was saved. ${error.message}`);
    throw error;
  }
}

/** What stands between a version and going live, checked against today's questions. */
export async function blockersFor(deps: EngineDeps, promptId: PromptId, pin: PromptPin) {
  const { checksum } = await findPrompt(deps, promptId, pin.version);
  const now = deps.clock.now().toISOString();
  const dataset = datasets[promptId];
  const inUse = (await deps.store.releases(promptId)).at(-1) ?? null;
  return promotionBlockers({
    candidate: { ...pin, checksum },
    inUse,
    evalRuns: await deps.store.evalRuns(promptId),
    datasetChecksum: datasetChecksum(dataset, now),
    criticalCases: casesOn(dataset, now).filter(({ critical }) => critical).map(({ id }) => id),
  });
}

const requireApprover = (person: Person) => {
  if (person.role !== "approver") throw new Refusal(403, "Only an approver can change which version is live.");
};

export async function promote(deps: EngineDeps, promptId: PromptId, person: Person, pin: PromptPin, reason: string): Promise<Release> {
  requireApprover(person);
  const blockers = await blockersFor(deps, promptId, pin);
  if (blockers.length) throw new Refusal(409, `This version cannot go live. ${blockers.join(". ")}.`);
  const evalRun = (await deps.store.evalRuns(promptId)).filter((run) => samePin({ version: run.promptVersion, model: run.model }, pin)).at(-1);
  const release: Release = {
    id: deps.newId("release"),
    promptId,
    ...pin,
    kind: "promote",
    by: person.id,
    at: deps.clock.now().toISOString(),
    reason,
    evalRunId: evalRun?.id ?? null,
  };
  await deps.store.addRelease(release);
  return release;
}

/** Goes back to what was live before. It needs no eval, because in an incident it has to be quick. */
export async function rollBack(deps: EngineDeps, promptId: PromptId, person: Person, reason: string): Promise<Release> {
  requireApprover(person);
  const releases = await deps.store.releases(promptId);
  const target = rollbackTarget(releases);
  if (!target) throw new Refusal(409, "There is no earlier version to go back to.");
  const { version, model } = target;
  const release: Release = {
    id: deps.newId("release"),
    promptId,
    version,
    model,
    kind: "rollback",
    by: person.id,
    at: deps.clock.now().toISOString(),
    reason,
    evalRunId: null,
  };
  await deps.store.addRelease(release);
  return release;
}

/**
 * The release that was live before the current one. Versions that were rolled back are skipped, so going back twice
 * never returns to a version someone already pulled.
 */
export function rollbackTarget(releases: Release[]): PromptPin | null {
  const live: Release[] = [];
  for (const release of releases) {
    if (release.kind === "rollback") live.pop();
    else live.push(release);
  }
  return live.at(-2) ?? null;
}
