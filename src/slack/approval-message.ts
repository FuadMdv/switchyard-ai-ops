import { z } from "zod";
import { formatCents } from "@/lib/format";
import type { Approval, Run } from "@/lib/types";
import type { Message } from "./client";

const CLOSED = { approved: "Approved", rejected: "Rejected", expired: "Expired, nobody answered in time", superseded: "Closed, the payment changed or was canceled" };

/** What a button carries. The hash ties the press to the exact payment in the message. */
export const pressSchema = z.object({ approvalId: z.string(), actionHash: z.string() });

const section = (text: string) => ({ type: "section", text: { type: "mrkdwn", text } });
const plain = (text: string) => ({ type: "plain_text", text });

/**
 * The request as people see it in Slack, open or closed. The customer's name and the claim text stay in Switchyard:
 * a channel has more readers than the approval screen.
 */
export function approvalMessage(approval: Approval, run: Run, names: { requestedBy: string; decidedBy: string | null }, appUrl?: string): Message {
  const amount = formatCents(Number(approval.action.args.amountCents));
  const title = `${amount} for claim ${run.claimId}`;
  const link = appUrl ? `\n<${appUrl}/runs/${run.id}|See the estimate behind it>` : "";
  const about = `*${title}*\n${approval.reason}.\nAsked for by ${names.requestedBy}.${link}`;

  if (approval.status !== "pending") {
    const result = [CLOSED[approval.status], names.decidedBy && `by ${names.decidedBy}`].filter(Boolean).join(" ");
    return { text: `${title}: ${result}`, blocks: [section(about), section(`*${result}*`)] };
  }

  const value = JSON.stringify({ approvalId: approval.id, actionHash: approval.actionHash });
  const button = (decision: "approve" | "reject", label: string, style: "primary" | "danger") => ({
    type: "button", action_id: decision, text: plain(label), style, value,
    confirm: { title: plain(`${label} ${amount}?`), text: plain(`Claim ${run.claimId}. This cannot be undone here.`), confirm: plain(label), deny: plain("Go back"), style },
  });
  return { text: `${title} needs your approval`, blocks: [section(about), { type: "actions", elements: [button("approve", "Approve", "primary"), button("reject", "Reject", "danger")] }] };
}
