import { claudeProvider } from "@/ai/claude";
import type { ModelProvider } from "@/ai/model-provider";
import { recordedProvider } from "@/ai/recorded";
import { recordings } from "@/ai/recordings";
import type { EngineDeps } from "@/engine/deps";
import { mayCallClaude } from "@/lib/claude-limit";
import { officeClock } from "@/lib/clock";
import { database, postgresState, type SharedState } from "@/lib/shared-state";
import { createCompanyRecords, type CompanyRecords } from "@/mcp/company-records";
import { connectInProcess } from "@/mcp/in-process";
import { memoryStore } from "@/store/memory-store";
import { workflows } from "@/workflows";
import { buildSeed, countingIds, type PlatformState } from "./seed/build";
import { claimFiles } from "./seed/claims";
import { policies } from "./seed/policies";

export type Platform = { deps: EngineDeps; company: CompanyRecords };
type Options = Partial<Pick<EngineDeps, "clock" | "random" | "models">>;

export const hasApiKey = () => Boolean(process.env.ANTHROPIC_API_KEY);

function chooseModels(): ModelProvider {
  const recorded = recordedProvider(recordings);
  if (!hasApiKey()) return recorded;
  const claude = claudeProvider();
  // Past the daily limit the recorded answers take over. Each answer says where it came from.
  return { source: "live", ask: async (request) => ((await mayCallClaude()) ? claude : recorded).ask(request) };
}

function openPlatform(state: PlatformState, { clock = officeClock(), random = Math.random, models = chooseModels() }: Options = {}): Platform {
  const company = createCompanyRecords(claimFiles, policies, clock, state.books);
  return {
    company,
    deps: { store: memoryStore(state.tables), clock, random, models, tools: connectInProcess(company), workflows, newId: countingIds(state.nextIds) },
  };
}

/** The example history, continued with a clock that ticks and tools that work. */
export const createPlatform = async (options?: Options) => openPlatform(await buildSeed(), options);

/** All servers count the time from the same moment, or a retry could be due on one and not on another. */
type SharedPlatform = PlatformState & { startedAt: number };
const seed = async (): Promise<SharedPlatform> => ({ ...(await buildSeed()), startedAt: Date.now() });
const openShared = (state: SharedPlatform) => openPlatform(state, { clock: officeClock(state.startedAt) });

// Pages and API routes are bundled apart, so the shared copy lives on the global object.
const shared = globalThis as typeof globalThis & { switchyard?: Promise<Platform>; switchyardState?: SharedState<SharedPlatform> };
const inMemory = () => (shared.switchyard ??= createPlatform());
const sharedState = () => {
  const db = database();
  return db && (shared.switchyardState ??= postgresState(db, seed));
};

/** The platform to look at. */
export async function platform(): Promise<Platform> {
  const state = sharedState();
  return state ? openShared(await state.read()) : inMemory();
}

/** The platform for work that changes something. What it changed is saved when the work is done. */
export async function changePlatform<T>(work: (platform: Platform) => Promise<T>): Promise<T> {
  const state = sharedState();
  return state ? state.change((current) => work(openShared(current))) : work(await inMemory());
}
