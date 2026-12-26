import { OFFICE_TIME_ZONE, officeDay } from "./clock";
import { formatCents } from "./format";
import type { EventType, Json, RunStatus } from "./types";

/** How the screens say things. */

export const STATUS_WORDS: Record<RunStatus, string> = {
  queued: "Next in line",
  running: "Working",
  retrying: "Will try again",
  waiting_approval: "Needs approval",
  approval_expired: "Approval ran out",
  budget_hold: "Daily limit reached",
  completed: "Finished",
  rejected: "Rejected",
  canceled: "Canceled",
  failed: "Stopped",
  dead_letter: "Stopped",
};

export const STUCK: RunStatus[] = ["waiting_approval", "approval_expired", "budget_hold", "failed", "dead_letter"];

const dayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: OFFICE_TIME_ZONE });
const timeFormat = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: OFFICE_TIME_ZONE });

export const formatDay = (moment: string) => dayFormat.format(new Date(moment));
export const formatTime = (moment: string) => timeFormat.format(new Date(moment));

/** Only the time for today, the day as well for anything older. */
export const formatWhen = (moment: string, today: string) => (officeDay(moment) === today ? formatTime(moment) : `${formatDay(moment)}, ${formatTime(moment)}`);

/** "45 min", "5 h", "3 h 35 min" */
export const formatMinutes = (minutes: number) => [minutes >= 60 && `${Math.floor(minutes / 60)} h`, (minutes % 60 > 0 || minutes < 60) && `${minutes % 60} min`].filter(Boolean).join(" ");

const COUNT_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
/** Small numbers read better as words in a sentence. */
export const countWord = (count: number) => COUNT_WORDS[count] ?? String(count);
export const capitalize = (sentence: string) => sentence.charAt(0).toUpperCase() + sentence.slice(1);

/** "8 s", "5 min", "3 h", "2 days": how long something took, with one unit. */
export function formatTook(milliseconds: number) {
  const minutes = milliseconds / 60_000;
  if (minutes < 1) return `${Math.max(1, Math.round(milliseconds / 1000))} s`;
  if (minutes < 60) return `${Math.floor(minutes)} min`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h`;
  const days = Math.floor(minutes / (24 * 60));
  return `${days} ${days === 1 ? "day" : "days"}`;
}

/** Model calls cost fractions of a cent, so small sums are shown in cents. */
export const formatCost = (dollars: number) => (dollars >= 1 ? `$${dollars.toFixed(2)}` : `${Number((dollars * 100).toFixed(1))}¢`);

export const modelName = (model: string) => model.replace(/^claude-/, "").replace(/-(\d)-(\d)$/, " $1.$2").replace(/^./, (letter) => letter.toUpperCase());

/** "issue_payment: The service is down" reads better without the name of the tool. */
export const plainError = (error: string) => error.replace(/^[a-z_]+: /, "");

const text = (value: Json | undefined) => (typeof value === "string" ? value : "");

/** One line of the history as a sentence. */
export function eventSentence(type: EventType, data: { [key: string]: Json }): string {
  switch (type) {
    case "run_created": return "Started";
    case "model_called": return `Asked ${modelName(text(data.model))}, prompt version ${data.promptVersion}`;
    case "tool_called": return data.error ? `Tool failed. ${plainError(text(data.error))}` : `Used the tool ${text(data.tool)}`;
    case "branch_taken": return `Chose: ${text(data.label)}`;
    case "step_completed": return "Step finished";
    case "step_failed": return `Step failed. ${plainError(text(data.error))}`;
    case "retry_scheduled": return `Will try again in ${Math.max(1, Math.round(Number(data.delayMs) / 1000))} s`;
    case "lease_expired": return "The worker went silent, another one took over";
    case "dead_lettered": return `Gave up after ${data.attempts} attempts`;
    case "run_failed": return "Stopped. Another try would not help";
    case "budget_blocked": return `Stopped before a call that could go over the daily limit of ${formatCost(Number(data.limitDollars))}`;
    case "approval_requested": return `Asked for approval. ${text(data.reason)}`;
    case "approval_decided": return `${data.decision === "approve" ? "Approved" : "Rejected"}. ${text(data.note)}`;
    case "approval_expired": return "Nobody decided in 24 hours";
    case "approval_superseded": return "The earlier request no longer counts";
    case "approval_not_needed": return "Under the limit, no approval needed";
    case "amended": return `Changed the amount${amountIn(data.changed)}`;
    case "requeued": return `Sent back to the queue. ${text(data.reason)}`;
    case "resumed": return text(data.reason) || "Continued";
    case "run_completed": return `Finished: ${text(data.outcome)}`;
    case "canceled": return `Canceled. ${text(data.reason)}`;
  }
}

function amountIn(changed: Json | undefined) {
  const cents = changed && typeof changed === "object" && !Array.isArray(changed) ? changed.amountCents : null;
  return typeof cents === "number" ? ` to ${formatCents(cents)}` : "";
}
