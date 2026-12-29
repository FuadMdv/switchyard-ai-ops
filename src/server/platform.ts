import type { EngineDeps } from "@/engine/deps";
import { officeClock } from "@/lib/clock";
import { companyDatabase } from "@/lib/company-database";
import { database, postgresState, type SharedState } from "@/lib/shared-state";
import { createCompanyRecords, type CompanyRecords } from "@/mcp/company-records";
import { connectInProcess } from "@/mcp/in-process";
import { memoryStore } from "@/store/memory-store";
import { workflows } from "@/workflows";
import { companyDeps } from "./company";
import { chooseModels } from "./models";
import { buildSeed, countingIds, type PlatformState } from "./seed/build";
import { claimFiles } from "./seed/claims";
import { policies } from "./seed/policies";

export type Platform = { deps: EngineDeps };
/** The demo, whose pretend claims system tests can look into. */
type DemoPlatform = Platform & { company: CompanyRecords };
type Options = Partial<Pick<EngineDeps, "clock" | "random" | "models">>;

function openPlatform(state: PlatformState, { clock = officeClock(), random = Math.random, models = chooseModels() }: Options = {}): DemoPlatform {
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
/** On the company's own tables nothing is held in memory, so there is nothing to load or save around the work. */
const onTables = (): Platform | null => {
  const db = companyDatabase();
  return db && { deps: companyDeps(db, chooseModels()) };
};
const inMemory = () => (shared.switchyard ??= createPlatform());
const sharedState = () => {
  const db = database();
  return db && (shared.switchyardState ??= postgresState(db, seed));
};

/** The platform to look at. */
export async function platform(): Promise<Platform> {
  const company = onTables();
  if (company) return company;
  const state = sharedState();
  return state ? openShared(await state.read()) : inMemory();
}

/** The platform for work that changes something. What it changed is saved when the work is done. */
export async function changePlatform<T>(work: (platform: Platform) => Promise<T>): Promise<T> {
  const company = onTables();
  if (company) return work(company);
  const state = sharedState();
  return state ? state.change((current) => work(openShared(current))) : work(await inMemory());
}
