import { recordedProvider } from "@/ai/recorded";
import { recordings } from "@/ai/recordings";
import type { EngineDeps } from "@/engine/deps";
import { manualClock } from "@/lib/clock";
import { seededRandom } from "@/lib/random";
import { createCompanyRecords, emptyBooks, type CompanyBooks } from "@/mcp/company-records";
import { connectInProcess } from "@/mcp/in-process";
import { emptyTables, memoryStore, type MemoryTables } from "@/store/memory-store";
import { workflows } from "@/workflows";
import { claimFiles } from "./claims";
import { seedFaults } from "./faults";
import { replayHistory } from "./history";
import { officeTime } from "./office-time";
import { policies } from "./policies";

const FIRST_NUMBER = { run: 1001, task: 1, call: 1, approval: 201, release: 1, eval: 1 };
export const PREFIX = { run: "RUN", task: "T", call: "C", approval: "AP", release: "R", eval: "EV" };

export type NextIds = typeof FIRST_NUMBER;

export function countingIds(next: NextIds): EngineDeps["newId"] {
  return (kind) => `${PREFIX[kind]}-${next[kind]++}`;
}

/** Everything that changes while the platform runs. The rest is code. */
export type PlatformState = { tables: MemoryTables; books: CompanyBooks; nextIds: NextIds };

/** Builds the two weeks of example data. The same every time. */
export async function buildSeed(): Promise<PlatformState> {
  const state: PlatformState = { tables: emptyTables(), books: emptyBooks(), nextIds: { ...FIRST_NUMBER } };
  const clock = manualClock(officeTime("12-09 09:00"));
  const { hooks, wrapModels } = seedFaults(clock);
  const deps: EngineDeps = {
    store: memoryStore(state.tables),
    clock,
    random: seededRandom(1223),
    models: wrapModels(recordedProvider(recordings)),
    tools: connectInProcess(createCompanyRecords(claimFiles, policies, clock, state.books), hooks),
    workflows,
    newId: countingIds(state.nextIds),
  };
  await replayHistory(deps, clock);
  await deps.tools.close();
  return state;
}
