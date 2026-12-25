import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { people } from "@/server/people";

export const authId = (personId: string) =>
  `00000000-0000-0000-0000-${String(people.findIndex(({ id }) => id === personId) + 1).padStart(12, "0")}`;

/** A real Postgres in this process, with our migration and the parts of Supabase it relies on. */
export async function openDatabase() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; grant usage on schema auth to anon, authenticated;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  `);
  await db.exec(readFileSync("supabase/migrations/0001_switchyard.sql", "utf8"));
  for (const { id, name, title, role } of people) {
    await db.query("insert into people (id, auth_id, name, title, role) values ($1, $2, $3, $4, $5)", [id, authId(id), name, title, role]);
  }
  return db;
}
