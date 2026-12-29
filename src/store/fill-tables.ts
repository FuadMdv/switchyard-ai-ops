import type { Db } from "@/lib/shared-state";
import type { Approval } from "@/lib/types";
import type { MemoryTables } from "./memory-store";
import { companySql } from "./company-sql";
import { insert } from "./sql-rows";

const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** Moves every moment in the example, so that its last day becomes today. Calendar dates inside claims stay. */
function moved<T>(value: T, milliseconds: number): T {
  if (typeof value === "string") return (MOMENT.test(value) ? new Date(Date.parse(value) + milliseconds).toISOString() : value) as T;
  if (Array.isArray(value)) return value.map((item) => moved(item, milliseconds)) as T;
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, moved(item, milliseconds)])) as T;
}

/** Copies the example history into empty tables, in one piece. */
export async function fillTables(db: Db, tables: MemoryTables, moveBy: number) {
  const records = <T>(items: Iterable<T>) => [...items].map((item) => moved(item, moveBy));
  await companySql(db).transaction(async (tx) => {
    const add = async (table: string, items: object[]) => {
      for (const item of items) await insert(tx, table, item as Record<string, unknown>);
    };
    const runs = records(tables.runs.values());
    await add("prompt_versions", records(tables.promptVersions));
    await add("eval_runs", records(tables.evalRuns));
    await add("releases", records(tables.releases));
    await add("runs", runs.map(({ state: _, ...run }) => run));
    await add("run_states", runs.map(({ id, state }) => ({ runId: id, state })));
    await add("run_events", records(tables.events));
    await add("tasks", records(tables.tasks.values()));
    await add("model_calls", records(tables.modelCalls));

    // The database lets a request start only as pending. A decision is then made on it, as in real life.
    for (const approval of records(tables.approvals.values())) {
      await insert(tx, "approvals", { ...approval, status: "pending", decidedBy: null, decidedAt: null, note: null } satisfies Approval);
      if (approval.status === "pending") continue;
      const { id, status, decidedBy, decidedAt, note } = approval;
      await tx.query("update approvals set status = $2, decided_by = $3, decided_at = $4, note = $5 where id = $1", [id, status, decidedBy, decidedAt, note]);
    }
  });
}
