import { hostname } from "node:os";
import { setTimeout as pause } from "node:timers/promises";
import { expireApprovals } from "@/engine/actions";
import { workOnce } from "@/engine/worker";
import { companyDatabase } from "@/lib/company-database";
import { companyDeps } from "@/server/company";
import { chooseModels } from "@/server/models";

/** `npm run worker` does the due steps until it is stopped. Start as many as you like: each task goes to one of them. */
const IDLE_MS = 1_000;
const db = companyDatabase();
if (!db) throw new Error("Set COMPANY_DATABASE_URL first.");

const deps = companyDeps(db, chooseModels());
const name = `worker-${hostname().split(".")[0]}-${process.pid}`;
let isStopping = false;
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => void (isStopping = true));

console.log(`${name} started.`);
while (!isStopping) {
  try {
    await expireApprovals(deps);
    if (await workOnce(deps, name)) continue;
  } catch (error) {
    // The lease of an unfinished task runs out, and a worker takes it again.
    console.error(error);
  }
  await pause(IDLE_MS);
}
console.log(`${name} finished its step and stopped.`);
process.exit(0);
