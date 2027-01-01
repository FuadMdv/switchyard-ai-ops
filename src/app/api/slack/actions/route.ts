import { companyDatabase } from "@/lib/company-database";
import { companyDeps } from "@/server/company";
import { chooseModels } from "@/server/models";
import { slackFromSettings } from "@/slack/client";
import { handlePress } from "@/slack/press";
import { isFromSlack } from "@/slack/signature";

/** Slack calls this when somebody presses a button. There is no session here: the signature is the key. */
export async function POST(request: Request) {
  const db = companyDatabase();
  const slack = slackFromSettings();
  const secret = process.env.SLACK_SIGNING_SECRET;
  if (!db || !slack || !secret) return Response.json({ message: "Slack is not set up." }, { status: 404 });

  const body = await request.text();
  if (!isFromSlack(request, body, secret)) return Response.json({ message: "This request is not from Slack." }, { status: 401 });

  await handlePress(db, companyDeps(db, chooseModels()), slack, JSON.parse(new URLSearchParams(body).get("payload") ?? "null"));
  return new Response(null, { status: 200 });
}
