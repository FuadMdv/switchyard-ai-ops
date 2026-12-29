import { createInterface } from "node:readline/promises";
import { companyDatabase } from "@/lib/company-database";
import { saveAccount } from "@/server/accounts";

/** `npm run account -- <person id> <email>`. The password is asked for, so it does not stay in the shell's history. */
const [personId, email] = process.argv.slice(2);
const db = companyDatabase();
if (!db) throw new Error("Set COMPANY_DATABASE_URL first.");
if (!personId || !email) throw new Error("Write it like this: npm run account -- graham graham@pellbrook.example");

const input = createInterface({ input: process.stdin, output: process.stdout });
const password = await input.question("New password, at least 12 characters: ");
input.close();
await saveAccount(db, personId, email, password);
console.log(`${email} can sign in now.`);
process.exit(0);
