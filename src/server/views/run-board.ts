import { daysBetween, officeDay } from "@/lib/clock";
import type { Person, Run } from "@/lib/types";
import { STATUS_WORDS, STUCK } from "@/lib/words";
import { personById } from "../people";
import type { Platform } from "../platform";
import { headlineOf, runDetail, stepsOf } from "./runs";
import { runLine } from "./shared";

/** How a run went: the AI finished it alone, it stopped for a person at least once, or it is still moving. */
export type HowItWent = "alone" | "person" | "moving";

/** Every run, newest first, with how it went and how far it came. */
export async function runBoard(opened: Platform, person: Person) {
  const { store, clock } = opened.deps;
  const [runs, events] = await Promise.all([store.runs(), store.events()]);

  // Starting a run is not help. Approving, repeating, changing or canceling it is.
  const helped = new Set(events.filter(({ type, actor }) => type !== "run_created" && personById(actor)).map(({ runId }) => runId));
  const howItWent = ({ id, status }: Run): HowItWent => (helped.has(id) || STUCK.includes(status) ? "person" : status === "completed" ? "alone" : "moving");

  const lines = await Promise.all(runs.map(async (run) => {
    const { id, claimId, workflowId, workflowTitle, createdAt, updatedAt, finishedAt, status, outcome } = runLine(run, []);
    const waits = STUCK.includes(status);
    const isOpen = waits || finishedAt === null;
    return {
      id, claimId, workflowId, workflowTitle, createdAt, updatedAt, status, waits,
      day: officeDay(createdAt),
      how: howItWent(run),
      result: waits ? headlineOf(await runDetail(opened, person, id)) : (outcome ?? STATUS_WORDS[status]),
      /** One mark per step on this run's way: who does it and how far it is. */
      marks: stepsOf(run, events.filter(({ runId }) => runId === id))
        .filter(({ step, state }) => step.kind !== "end" && state !== "skipped")
        .map(({ step, state }) => ({ id: step.id, title: step.title, kind: step.kind, state })),
      /** From the start to the end, or to now while the run is open. */
      tookMs: Date.parse(isOpen ? clock.now().toISOString() : finishedAt!) - Date.parse(createdAt),
    };
  }));

  const today = officeDay(clock.now());
  const isWeekend = (day: string) => [0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay());
  const count = (how: HowItWent) => lines.filter((line) => line.how === how).length;
  return {
    today,
    /** The office is closed at weekends, so a weekend day counts only if a run started on it. */
    days: daysBetween(lines[0]?.day ?? today, today).filter((day) => !isWeekend(day) || lines.some((line) => line.day === day)),
    runs: lines.reverse(),
    totals: { runs: lines.length, alone: count("alone"), person: count("person"), moving: count("moving") },
  };
}
export type RunBoard = Awaited<ReturnType<typeof runBoard>>;
export type BoardRun = RunBoard["runs"][number];
