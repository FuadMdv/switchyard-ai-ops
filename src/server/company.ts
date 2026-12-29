import { randomInt } from "node:crypto";
import type { EngineDeps } from "@/engine/deps";
import { realClock } from "@/lib/clock";
import { postgresState, type Db } from "@/lib/shared-state";
import { createCompanyRecords, emptyBooks, type OpenRecords } from "@/mcp/company-records";
import { connectInProcess } from "@/mcp/in-process";
import { companySql } from "@/store/company-sql";
import { sqlStore } from "@/store/sql-store";
import { workflows } from "@/workflows";
import { PREFIX } from "./seed/build";
import { claimFiles } from "./seed/claims";
import { policies } from "./seed/policies";

const ID_LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
/** "RUN-7K2M9QXA". Several servers and workers make ids at once, so they cannot count. */
const randomId: EngineDeps["newId"] = (kind) =>
  `${PREFIX[kind]}-${Array.from({ length: 8 }, () => ID_LETTERS[randomInt(ID_LETTERS.length)]).join("")}`;

/** The pretend claims system keeps its receipts in one row, so a payment is known to every worker, also after a crash. */
export function claimsSystem(db: Db): OpenRecords {
  const books = postgresState(db, emptyBooks, () => "company");
  return (work) => books.change((state) => work(createCompanyRecords(claimFiles, policies, realClock, state)));
}

/** The engine on the company's own tables, with the real time. The web app and the worker both use it. */
export const companyDeps = (db: Db, models: EngineDeps["models"]): EngineDeps => ({
  store: sqlStore(companySql(db)),
  clock: realClock,
  random: Math.random,
  models,
  tools: connectInProcess(claimsSystem(db)),
  workflows,
  newId: randomId,
});
