import type { Db, Query } from "@/lib/shared-state";
import type { Queries, Sql } from "./sql-rows";

const asQueries = (query: Query): Queries => ({
  query: async <Row>(text: string, values?: unknown[]) => ({ rows: (await query(text, values)) as Row[] }),
});

/** Lets `sqlStore` work over the connection of the app. */
export const companySql = (db: Db): Sql => ({
  ...asQueries(db.query),
  transaction: (work) => db.transaction((query) => work(asQueries(query))),
});
