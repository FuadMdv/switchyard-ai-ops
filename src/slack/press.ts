import { z } from "zod";
import { decideApproval } from "@/engine/actions";
import type { EngineDeps } from "@/engine/deps";
import { Refusal } from "@/lib/refusal";
import type { Db } from "@/lib/shared-state";
import { loadPeople, personById } from "@/server/people";
import { pressSchema } from "./approval-message";
import type { Slack } from "./client";

/** The part of Slack's button payload we read. */
const payloadSchema = z.object({
  type: z.literal("block_actions"),
  user: z.object({ id: z.string() }),
  actions: z.array(z.object({ action_id: z.enum(["approve", "reject"]), value: z.string() })).min(1),
});

async function personInSlack(db: Db, slackUserId: string) {
  const [row] = await db.query("select person_id from slack_users where slack_user_id = $1", [slackUserId]);
  await loadPeople(db);
  const person = row ? personById(String(row.person_id)) : null;
  if (!person) throw new Refusal(403, `Your Slack account is not connected to Switchyard yet. Give your administrator this id: ${slackUserId}`);
  return person;
}

/**
 * A press on Approve or Reject. It goes through the same rules as the button on the screen. The worker does the payment
 * and writes the result into the message, because Slack waits only three seconds for an answer.
 */
export async function handlePress(db: Db, deps: EngineDeps, slack: Slack, payload: unknown) {
  const press = payloadSchema.safeParse(payload);
  // Slack also reports presses that need nothing from us.
  if (!press.success) return;
  const { user, actions: [{ action_id: decision, value }] } = press.data;
  try {
    const person = await personInSlack(db, user.id);
    const { approvalId, actionHash } = pressSchema.parse(JSON.parse(value));
    await decideApproval(deps, approvalId, person, { decision, actionHash, note: "Decided in Slack" });
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    await slack.tell(user.id, error.message);
  }
}
