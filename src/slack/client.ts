import { z } from "zod";

/** The few things Switchyard does in Slack. Tests pass a pretend one. */
export type Slack = {
  post(message: Message): Promise<{ channel: string; ts: string }>;
  update(at: { channel: string; ts: string }, message: Message): Promise<void>;
  /** A line only this person sees. */
  tell(slackUserId: string, text: string): Promise<void>;
};

export type Message = { text: string; blocks: object[] };

const TIMEOUT_MS = 10_000;
const reply = z.object({ ok: z.boolean(), error: z.string().optional(), channel: z.string().optional(), ts: z.string().optional() });

export function slackClient(token: string, channel: string): Slack {
  async function call(method: string, body: object) {
    const response = await fetch(`https://slack.com/api/${method}`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // Slack answers most mistakes with status 200 and `ok: false`. Too many calls get a 429 without JSON.
    if (!response.ok) throw new Error(`Slack ${method}: status ${response.status}`);
    const answer = reply.parse(await response.json());
    if (!answer.ok) throw new Error(`Slack ${method}: ${answer.error}`);
    return answer;
  }

  return {
    async post(message) {
      const { channel: id, ts } = await call("chat.postMessage", { channel, ...message });
      if (!id || !ts) throw new Error("Slack chat.postMessage: no message id came back");
      return { channel: id, ts };
    },
    update: async (at, message) => void (await call("chat.update", { ...at, ...message })),
    tell: async (user, text) => void (await call("chat.postEphemeral", { channel, user, text })),
  };
}

/** Null when Slack is not set up. Approvals then wait on the home screen only. */
export function slackFromSettings(): Slack | null {
  const { SLACK_BOT_TOKEN: token, SLACK_CHANNEL: channel } = process.env;
  return token && channel ? slackClient(token, channel) : null;
}
