import { recordedProvider } from "@/ai/recorded";
import type { ModelProvider } from "@/ai/model-provider";
import { recordings } from "@/ai/recordings";
import { decideApproval, startRun } from "@/engine/actions";
import type { EngineDeps } from "@/engine/deps";
import { workUntilIdle } from "@/engine/worker";
import { manualClock } from "@/lib/clock";
import { seededRandom } from "@/lib/random";
import type { WorkflowId } from "@/lib/types";
import { createCompanyRecords } from "@/mcp/company-records";
import type { CallHooks } from "@/mcp/company-server";
import { connectInProcess } from "@/mcp/in-process";
import { promptVersions } from "@/prompts/versions";
import { personById } from "@/server/people";
import { claimFiles } from "@/server/seed/claims";
import { policies } from "@/server/seed/policies";
import { memoryStore } from "@/store/memory-store";
import type { Store } from "@/store/store";
import { workflows } from "@/workflows";

export const person = (id: string) => personById(id)!;

type Options = { store?: Store; hooks?: CallHooks; models?: ModelProvider; workflows?: EngineDeps["workflows"] };

/** A fresh engine with the example claims, every prompt released at version 2 or 1, and a clock the test moves. */
export async function testEngine({ store = memoryStore(), hooks, models = recordedProvider(recordings), workflows: list = workflows }: Options = {}) {
  const clock = manualClock("2026-12-23T14:00:00Z");
  const company = createCompanyRecords(claimFiles, policies, clock);
  let count = 0;
  const deps: EngineDeps = {
    store,
    clock,
    random: seededRandom(7),
    models,
    tools: connectInProcess(company, hooks),
    workflows: list,
    newId: (kind) => `${kind}-${String(++count).padStart(4, "0")}`,
  };
  for (const version of promptVersions) await store.addPromptVersion(version);
  for (const [promptId, version] of [["notice-reader", 2], ["coverage-reader", 1], ["estimate-reviewer", 2], ["letter-writer", 2]] as const) {
    await store.addRelease({ id: deps.newId("release"), promptId, version, model: "claude-opus-5-6", kind: "first", by: "graham", at: clock.now().toISOString(), reason: "Test", evalRunId: null });
  }

  return {
    deps,
    clock,
    company,
    store,
    start: (workflowId: WorkflowId, claimId: string, by = "theo") => startRun(deps, { workflowId, claimId, by }),
    /** Works, and moves the clock over retry pauses, until nothing is queued. */
    async finish(worker = "worker-1") {
      for (let round = 0; round < 50; round++) {
        await workUntilIdle(deps, worker);
        const next = (await store.tasks()).filter(({ status }) => status === "queued").map(({ runAfter }) => runAfter).sort()[0];
        if (!next) return;
        clock.moveTo(next);
      }
      throw new Error("The engine never became idle");
    },
    async pending() {
      return (await store.approvals()).find(({ status }) => status === "pending")!;
    },
    async approve(by = "marisol") {
      const approval = (await store.approvals()).find(({ status }) => status === "pending")!;
      return decideApproval(deps, approval.id, person(by), { decision: "approve", actionHash: approval.actionHash, note: "Checked" });
    },
    typesOf: async (runId: string) => (await store.events(runId)).map(({ type }) => type),
  };
}
export type TestEngine = Awaited<ReturnType<typeof testEngine>>;
