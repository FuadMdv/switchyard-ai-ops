import { z } from "zod";
import { CAUSES } from "@/mcp/company-schemas";
import type { PromptTask } from "../task";

export const MISSING_FACTS = ["loss_date", "cause", "rooms", "photos", "item_list"] as const;

export type NoticeInput = { receivedOn: string; notice: string };

const output = z.object({
  cause: z.enum(CAUSES),
  lossDate: z.iso.date().nullable(),
  /** The exact words the date came from. */
  lossDateQuote: z.string().nullable(),
  rooms: z.array(z.string()),
  /** Damage is still spreading, or the home is not safe tonight. */
  emergency: z.boolean(),
  missing: z.array(z.enum(MISSING_FACTS)),
  summary: z.string(),
});
export type NoticeReading = z.infer<typeof output>;

export const noticeReader: PromptTask<NoticeInput, NoticeReading> = {
  promptId: "notice-reader",
  title: "Read the customer's notice",
  output,
  maxOutputTokens: 2_000,
  problems(reading, { receivedOn, notice }) {
    const problems: string[] = [];
    if (reading.lossDate && reading.lossDate > receivedOn) problems.push("The loss date is after the notice arrived");
    if (reading.lossDate && !reading.lossDateQuote) problems.push("The loss date has no quote");
    if (reading.lossDateQuote && !notice.includes(reading.lossDateQuote)) problems.push("The date quote is not in the notice");
    if (!reading.lossDate && !reading.missing.includes("loss_date")) problems.push("The missing loss date is not listed");
    return problems;
  },
};
