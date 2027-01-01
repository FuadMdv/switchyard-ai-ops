import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_AGE_SECONDS = 5 * 60;

export const signatureOf = (secret: string, timestamp: string, body: string) =>
  `v0=${createHmac("sha256", secret).update(`v0:${timestamp}:${body}`).digest("hex")}`;

/** True only for a request Slack signed in the last five minutes. An older one may be a recording played again. */
export function isFromSlack(request: Request, body: string, secret: string, now = Date.now()) {
  const timestamp = request.headers.get("x-slack-request-timestamp") ?? "";
  const given = Buffer.from(request.headers.get("x-slack-signature") ?? "");
  const expected = Buffer.from(signatureOf(secret, timestamp, body));
  const age = Math.abs(now / 1000 - Number(timestamp));
  return /^\d+$/.test(timestamp) && age <= MAX_AGE_SECONDS && given.length === expected.length && timingSafeEqual(given, expected);
}
