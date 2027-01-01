import { beforeAll, describe, expect, it, vi } from "vitest";
import { recordedProvider } from "@/ai/recorded";
import { recordings } from "@/ai/recordings";
import { workUntilIdle } from "@/engine/worker";
import { startRun } from "@/engine/actions";
import type { Db } from "@/lib/shared-state";
import { claimsSystem, companyDeps } from "@/server/company";
import { people } from "@/server/people";
import { buildSeed } from "@/server/seed/build";
import { slackClient, type Message, type Slack } from "@/slack/client";
import { handlePress } from "@/slack/press";
import { isFromSlack, signatureOf } from "@/slack/signature";
import { syncSlack } from "@/slack/sync";
import { fillTables } from "@/store/fill-tables";
import { openEmptyDatabase } from "./support/company-database";

/** Remembers what would stand in the channel. */
function pretendSlack() {
  const channel = new Map<string, Message>();
  const told: { user: string; text: string }[] = [];
  const slack: Slack = {
    post: vi.fn(async (message) => {
      const ts = `${channel.size + 1}.0`;
      channel.set(ts, message);
      return { channel: "C0PAYMENTS", ts };
    }),
    update: vi.fn(async ({ ts }, message) => void channel.set(ts, message)),
    tell: async (user, text) => void told.push({ user, text }),
  };
  return { slack, channel, told };
}

type Button = { action_id: string; value: string };
const buttonsOf = (message: Message) => message.blocks.flatMap((block) => ("elements" in block ? (block.elements as Button[]) : []));
const press = (user: string, button: Button) => ({ type: "block_actions", user: { id: user }, actions: [button] });

let db: Db;
let deps: ReturnType<typeof companyDeps>;

beforeAll(async () => {
  db = await openEmptyDatabase();
  for (const { id, name, title, role } of people) await db.query("insert into people (id, name, title, role) values ($1, $2, $3, $4)", [id, name, title, role]);
  // Only the released prompts of the example: the requests of this test come from its own runs.
  const { tables } = await buildSeed();
  await fillTables(db, { ...tables, runs: new Map(), events: [], tasks: new Map(), modelCalls: [], approvals: new Map() }, 0);
  deps = companyDeps(db, recordedProvider(recordings));
  await db.query("insert into slack_users (slack_user_id, person_id) values ('UGRAHAM', 'graham'), ('UTHEO', 'theo')");
});

async function paymentToApprove() {
  const run = await startRun(deps, { workflowId: "estimate-review", claimId: "PB-4402", by: "theo" });
  await workUntilIdle(deps, "worker-1");
  return (await deps.store.approvals()).find((approval) => approval.runId === run.id)!;
}
const statusOf = async (id: string) => (await deps.store.approvals()).find((approval) => approval.id === id)!.status;

describe("approvals in Slack", () => {
  it("send one message for a request, also when two workers look at once", async () => {
    await paymentToApprove();
    const { slack, channel } = pretendSlack();
    await Promise.all([syncSlack(db, deps, slack), syncSlack(db, deps, slack)]);
    await syncSlack(db, deps, slack);
    expect(slack.post).toHaveBeenCalledTimes(1);
    const [message] = [...channel.values()];
    expect(message.text).toContain("needs your approval");
    expect(buttonsOf(message).map((button) => button.action_id)).toEqual(["approve", "reject"]);
    expect(JSON.stringify(message)).not.toMatch(/customer/i);
    await db.query("delete from slack_messages");
  });

  it("pay once after a press, and write the result into the message", async () => {
    const approval = (await deps.store.approvals()).find(({ status }) => status === "pending")!;
    const { slack, channel, told } = pretendSlack();
    await syncSlack(db, deps, slack);
    const [approve] = buttonsOf([...channel.values()][0]);

    await handlePress(db, deps, slack, press("UTHEO", approve));
    await handlePress(db, deps, slack, press("USTRANGER", approve));
    expect(told.map(({ text }) => text)).toEqual(["Only an approver can decide this.", expect.stringContaining("USTRANGER")]);
    expect(await statusOf(approval.id)).toBe("pending");

    const paidBefore = await claimsSystem(db)((records) => records.payments().length);
    await handlePress(db, deps, slack, press("UGRAHAM", approve));
    await handlePress(db, deps, slack, press("UGRAHAM", approve));
    expect(told.at(-1)).toEqual({ user: "UGRAHAM", text: "This request is already closed." });
    await workUntilIdle(deps, "worker-1");
    expect(await claimsSystem(db)((records) => records.payments().length)).toBe(paidBefore + 1);

    await syncSlack(db, deps, slack);
    await syncSlack(db, deps, slack);
    expect(slack.update).toHaveBeenCalledTimes(1);
    const [message] = [...channel.values()];
    expect(message.text).toContain("Approved by Graham Pike");
    expect(buttonsOf(message)).toEqual([]);
  });

  it("refuse a press on a payment that is not the one in the message", async () => {
    const approval = await paymentToApprove();
    const { slack, told } = pretendSlack();
    const value = JSON.stringify({ approvalId: approval.id, actionHash: "0".repeat(64) });
    await handlePress(db, deps, slack, press("UGRAHAM", { action_id: "approve", value }));
    expect(told[0].text).toContain("changed");
    expect(await statusOf(approval.id)).toBe("pending");
  });

  it("try again a minute after Slack was away", async () => {
    const { slack } = pretendSlack();
    vi.mocked(slack.post).mockRejectedValueOnce(new Error("Slack chat.postMessage: status 503"));
    await expect(syncSlack(db, deps, slack)).rejects.toThrow("503");
    await syncSlack(db, deps, slack);
    expect(slack.post).toHaveBeenCalledTimes(1);
    await db.query("update slack_messages set busy_until = now() - interval '1 second' where message_ts is null");
    await syncSlack(db, deps, slack);
    expect(slack.post).toHaveBeenCalledTimes(2);
  });
});

describe("the address Slack calls", () => {
  const SECRET = "a secret for this test";
  const signed = (body: string, timestamp = String(Math.floor(Date.now() / 1000)), signature = signatureOf(SECRET, timestamp, body)) =>
    new Request("http://localhost/api/slack/actions", { method: "POST", body, headers: { "x-slack-request-timestamp": timestamp, "x-slack-signature": signature } });

  it("takes only fresh requests with Slack's signature", () => {
    const old = String(Math.floor(Date.now() / 1000) - 301);
    expect(isFromSlack(signed("payload=1"), "payload=1", SECRET)).toBe(true);
    expect(isFromSlack(signed("payload=1"), "payload=2", SECRET)).toBe(false);
    expect(isFromSlack(signed("payload=1"), "payload=1", "another secret")).toBe(false);
    expect(isFromSlack(signed("payload=1", old), "payload=1", SECRET)).toBe(false);
    expect(isFromSlack(new Request("http://localhost/"), "", SECRET)).toBe(false);
  });

  it("matches the example in Slack's documentation", () => {
    const body = "token=xyzz0WbapA4vBCDEFasx0q6G&team_id=T1DC2JH3J&team_domain=testteamnow&channel_id=G8PSS9T3V&channel_name=foobar&user_id=U2CERLKJA&user_name=roadrunner&command=%2Fwebhook-collect&text=&response_url=https%3A%2F%2Fhooks.slack.com%2Fcommands%2FT1DC2JH3J%2F397700885554%2F96rGlfmibIGlgcZRskXaIFfN&trigger_id=398738663015.47445629121.803a0bc887a14d10d2c447fce8b6703c";
    expect(signatureOf("8f742231b10e8888abcd99yyyzzz85a5", "1531420618", body)).toBe("v0=a2114d57b48eac39b9ad189dd8316235a7b4a8d21a10bd27519666489c69b503");
  });

  it("is closed without the settings, and to anyone without the signature", async () => {
    vi.doMock("@/lib/company-database", () => ({ companyDatabase: () => db }));
    vi.resetModules();
    const { POST } = await import("@/app/api/slack/actions/route");
    expect((await POST(signed("payload=null"))).status).toBe(404);
    vi.stubEnv("SLACK_BOT_TOKEN", "a token for this test").stubEnv("SLACK_CHANNEL", "C0PAYMENTS").stubEnv("SLACK_SIGNING_SECRET", SECRET);
    expect((await POST(signed("payload=null", undefined, "v0=wrong"))).status).toBe(401);
    expect((await POST(signed("payload=null"))).status).toBe(200);
    vi.unstubAllEnvs();
  });
});

describe("the Slack client", () => {
  it("sends the token in the header and turns Slack's own errors into errors", async () => {
    const calls = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ ok: true, channel: "C0PAYMENTS", ts: "1.0" })).mockResolvedValueOnce(Response.json({ ok: false, error: "not_in_channel" }));
    const slack = slackClient("a token for this test", "C0PAYMENTS");
    expect(await slack.post({ text: "Hello", blocks: [] })).toEqual({ channel: "C0PAYMENTS", ts: "1.0" });
    expect(calls.mock.calls[0]).toEqual(["https://slack.com/api/chat.postMessage", expect.objectContaining({ headers: expect.objectContaining({ authorization: "Bearer a token for this test" }) })]);
    await expect(slack.post({ text: "Hello", blocks: [] })).rejects.toThrow("not_in_channel");
    calls.mockRestore();
  });
});
