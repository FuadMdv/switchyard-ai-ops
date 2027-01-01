import type { EngineDeps } from "@/engine/deps";
import type { Db } from "@/lib/shared-state";
import type { Approval } from "@/lib/types";
import { loadPeople, nameOf } from "@/server/people";
import { approvalMessage } from "./approval-message";
import type { Slack } from "./client";

/*
 * Brings Slack in line with the approvals: a message for every open request, and the result in the message once it is
 * closed, no matter whether that happened in Slack, on the screen or because time ran out.
 *
 * Every worker calls this. A line in slack_messages is taken for a minute before Slack is asked, so two workers do not
 * send the same message. After a crash between sending and saving a request can appear twice. That is better than never,
 * and harmless: a request is decided only once.
 */
const BUSY = "now() + interval '1 minute'";

export async function syncSlack(db: Db, { store }: Pick<EngineDeps, "store">, slack: Slack, appUrl = process.env.APP_URL) {
  const [approvals, messages] = await Promise.all([
    store.approvals(),
    db.query("select approval_id, shown_status::text as shown from slack_messages where message_ts is not null"),
  ]);
  const shown = new Map(messages.map((row) => [row.approval_id, row.shown]));
  const toPost = approvals.filter(({ id, status }) => status === "pending" && !shown.has(id));
  const toClose = approvals.filter(({ id, status }) => status !== "pending" && shown.get(id) === "pending");
  if (!toPost.length && !toClose.length) return;

  await loadPeople(db);
  const messageFor = async (approval: Approval) => {
    const run = (await store.run(approval.runId))!;
    return approvalMessage(approval, run, { requestedBy: nameOf(approval.requestedBy)!, decidedBy: nameOf(approval.decidedBy) }, appUrl);
  };

  for (const approval of toPost) {
    const taken = await db.query(
      `insert into slack_messages as m (approval_id, busy_until) values ($1, ${BUSY})
       on conflict (approval_id) do update set busy_until = excluded.busy_until where m.message_ts is null and m.busy_until < now()
       returning approval_id`,
      [approval.id],
    );
    if (!taken.length) continue;
    const { channel, ts } = await slack.post(await messageFor(approval));
    await db.query("update slack_messages set channel = $2, message_ts = $3, busy_until = now() where approval_id = $1", [approval.id, channel, ts]);
  }

  for (const approval of toClose) {
    const [taken] = await db.query(
      `update slack_messages set busy_until = ${BUSY} where approval_id = $1 and shown_status = 'pending' and busy_until <= now() returning channel, message_ts`,
      [approval.id],
    );
    if (!taken) continue;
    await slack.update({ channel: String(taken.channel), ts: String(taken.message_ts) }, await messageFor(approval));
    await db.query("update slack_messages set shown_status = $2::approval_status where approval_id = $1", [approval.id, approval.status]);
  }
}
