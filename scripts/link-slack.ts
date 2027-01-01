import { companyDatabase } from "@/lib/company-database";

/** `npm run slack:link -- <person id> <Slack member id>`. The member id is in the person's Slack profile, under "Copy member ID". */
const [personId, slackUserId] = process.argv.slice(2);
const db = companyDatabase();
if (!db) throw new Error("Set COMPANY_DATABASE_URL first.");
if (!personId || !slackUserId) throw new Error("Write it like this: npm run slack:link -- graham U012ABCDEF");

await db.query(
  "insert into slack_users (person_id, slack_user_id) values ($1, $2) on conflict (person_id) do update set slack_user_id = excluded.slack_user_id",
  [personId, slackUserId],
);
console.log(`${slackUserId} decides as ${personId} now.`);
process.exit(0);
