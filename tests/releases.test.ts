import { beforeEach, describe, expect, it } from "vitest";
import { addPromptVersion, blockersFor, promote, rollBack, startEval } from "@/engine/releases";
import { compareEvals, summarize } from "@/evals/compare";
import { datasetChecksum } from "@/evals/dataset";
import { datasets } from "@/evals/datasets";
import type { ModelId } from "@/lib/types";
import { person, testEngine, type TestEngine } from "./support/engine";

const OPUS: ModelId = "claude-opus-5-6";
const SONNET: ModelId = "claude-sonnet-5-6";
const PROMPT = "letter-writer";

let engine: TestEngine;
const evaluate = (version: number, model: ModelId) => startEval(engine.deps, engine.deps.models, PROMPT, { version, model }, "theo");
const blockers = (version: number, model: ModelId) => blockersFor(engine.deps, PROMPT, { version, model });
const goLive = (version: number, model: ModelId, by = "graham") => promote(engine.deps, PROMPT, person(by), { version, model }, "Better letters");

// Version 2 on Opus is in use.
beforeEach(async () => void (engine = await testEngine()));

describe("going live", () => {
  it("needs an eval of the new version and of the one in use", async () => {
    expect(await blockers(4, SONNET)).toEqual([expect.stringContaining("has no eval")]);
    await evaluate(4, SONNET);
    expect(await blockers(4, SONNET)).toEqual([expect.stringContaining("is in use and has no eval")]);
    await evaluate(2, OPUS);
    expect(await blockers(4, SONNET)).toEqual([]);
    expect(await goLive(4, SONNET)).toMatchObject({ kind: "promote", version: 4, model: SONNET, evalRunId: expect.any(String) });
  });

  it("is blocked when a case that passes today would fail", async () => {
    await evaluate(2, OPUS);
    await evaluate(3, SONNET);
    const reasons = (await blockers(3, SONNET)).join("\n");
    expect(reasons).toContain("Fails critical cases");
    expect(reasons).toContain("Fails cases that pass today: letter-PB-4403");
    await expect(goLive(3, SONNET)).rejects.toMatchObject({ status: 409 });
    expect((await engine.store.releases(PROMPT)).at(-1)).toMatchObject({ version: 2, model: OPUS });
  });

  it("stops counting an eval when questions are added", async () => {
    const early = datasetChecksum(datasets[PROMPT], "2026-12-15T15:00:00Z");
    expect(early).not.toBe(datasetChecksum(datasets[PROMPT], "2026-12-16T15:00:00Z"));
    const old = await evaluate(4, SONNET);
    await evaluate(2, OPUS);
    await engine.store.addEvalRun({ ...old, id: "older", model: "claude-haiku-5-5", datasetChecksum: early });
    expect(await blockers(4, "claude-haiku-5-5")).toEqual([expect.stringContaining("has no eval on today's questions")]);
  });

  it("is for approvers only", async () => {
    await expect(goLive(4, SONNET, "theo")).rejects.toMatchObject({ status: 403 });
    await expect(rollBack(engine.deps, PROMPT, person("theo"), "Bad letters")).rejects.toMatchObject({ status: 403 });
  });
});

describe("rolling back", () => {
  it("returns to the version before, needs no eval, and never to a pulled one", async () => {
    await expect(rollBack(engine.deps, PROMPT, person("graham"), "Nothing before")).rejects.toMatchObject({ status: 409 });
    await evaluate(2, OPUS);
    await evaluate(2, SONNET);
    await evaluate(4, SONNET);
    await goLive(2, SONNET);
    await goLive(4, SONNET);
    expect(await rollBack(engine.deps, PROMPT, person("graham"), "Bad letters")).toMatchObject({ version: 2, model: SONNET });
    expect(await rollBack(engine.deps, PROMPT, person("graham"), "Still bad")).toMatchObject({ version: 2, model: OPUS });
  });
});

describe("prompt versions", () => {
  it("are added, never changed", async () => {
    const added = await addPromptVersion(engine.deps, PROMPT, person("theo"), { system: "Write a letter in plain English.", note: "Shorter" });
    expect(added.version).toBe(5);
    await expect(engine.store.addPromptVersion({ ...added, system: "Another text" })).rejects.toThrow("already exists");
  });
  it("stay the same for a run that has started", async () => {
    const { id } = await engine.start("customer-update", "PB-4401");
    await evaluate(2, OPUS);
    await evaluate(4, SONNET);
    await goLive(4, SONNET);
    await engine.finish();
    expect((await engine.store.modelCalls()).find(({ runId }) => runId === id)).toMatchObject({ promptVersion: 2, model: OPUS });
  });
  it("cannot be tested without a recorded answer or a key", async () => {
    await addPromptVersion(engine.deps, PROMPT, person("theo"), { system: "Write a letter in plain English.", note: "Shorter" });
    await expect(evaluate(5, OPUS)).rejects.toThrow("no recorded answer");
    expect(await engine.store.evalRuns(PROMPT)).toEqual([]);
  });
});

it("compares two results case by case", async () => {
  const before = await evaluate(2, SONNET);
  const after = await evaluate(3, SONNET);
  const { cases } = compareEvals(before, after);
  expect(cases.filter(({ change }) => change === "regressed").map(({ caseId }) => caseId)).toEqual(["letter-PB-4403", "letter-PB-4404", "letter-PB-4412"]);
  expect(summarize(after)).toMatchObject({ total: 6, passed: 3, passRate: 0.5 });
});
