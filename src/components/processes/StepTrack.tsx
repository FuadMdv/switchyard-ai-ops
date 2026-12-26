import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { RunStatus } from "@/lib/types";
import type { Workflows } from "@/server/views/workflows";
import { STEP_ICONS } from "../steps";

type Step = Workflows["workflows"][number]["steps"][number];

const KIND_WORDS = { ai: "Claude", tool: "Tool", condition: "Our code", approval: "A person", end: "The end" };
const WAITING: Partial<Record<RunStatus, string>> = { waiting_approval: "Waits for approval", dead_letter: "Gave up", failed: "Stopped", approval_expired: "Not decided in time", budget_hold: "Over the daily limit" };

/** The steps from left to right, how many runs went through each, and the runs that stand at one now. */
export function StepTrack({ steps }: { steps: Step[] }) {
  const titleOf = (id: string) => steps.find((step) => step.id === id)!.title;
  // An end is named where the way leads to it, so it needs no place of its own.
  const track = steps.filter(({ kind }) => kind !== "end");
  return (
    <ol className="track" style={{ "--steps": track.length } as React.CSSProperties}>
      {track.map(({ id, title, kind, next, runsPassed, runsHere }, index) => (
        <li key={id} data-kind={kind}>
          <div className="card stop">
            <span>{STEP_ICONS[kind]} {KIND_WORDS[kind]}</span>
            <h2>{title}</h2>
            {next.length > 1 && <ul>{next.map(({ label, to }) => <li key={to}><small>{label}</small>{titleOf(to)}</li>)}</ul>}
            <p><b>{runsPassed}</b> {runsPassed === 1 ? "run" : "runs"} done</p>
            {index < track.length - 1 && <ChevronRight />}
          </div>
          <div>{runsHere.map((run) => (
            <Link key={run.id} className="standing" data-stuck={run.status in WAITING || undefined} href={`/runs/${run.id}`}><b>{run.claimId}</b><small>{WAITING[run.status] ?? "Here now"}</small></Link>
          ))}</div>
        </li>
      ))}
    </ol>
  );
}
