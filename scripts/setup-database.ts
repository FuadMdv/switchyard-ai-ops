import { NOW } from "@/lib/clock";
import { companyDatabase } from "@/lib/company-database";
import { buildSeed } from "@/server/seed/build";
import { people } from "@/server/people";
import { claimsSystem } from "@/server/company";
import { fillTables } from "@/store/fill-tables";
import { migrate } from "./database";

/** `npm run db:setup` creates the tables. With `-- --example` it also adds the example people and their two weeks of work. */
const db = companyDatabase();
if (!db) throw new Error("Set COMPANY_DATABASE_URL first.");

const added = await migrate(db, (sql) => db.query(sql));
console.log(added.length ? `Added: ${added.join(", ")}` : "The tables are up to date.");

if (process.argv.includes("--example")) {
  if ((await db.query("select 1 from people limit 1")).length) throw new Error("There are people in this database. The example goes only into an empty one.");
  for (const { id, name, title, role } of people) {
    await db.query("insert into people (id, name, title, role) values ($1, $2, $3, $4)", [id, name, title, role]);
  }
  const { tables, books } = await buildSeed();
  await fillTables(db, tables, Date.now() - Date.parse(NOW));
  await claimsSystem(db)((records) => records.restore(books));
  console.log("Added the example. Give somebody a password next: npm run account -- graham graham@pellbrook.example");
}
process.exit(0);
