import { ArrowUpRight, Timer } from "lucide-react";
import Link from "next/link";
import { formatTime, formatTook } from "@/lib/words";
import type { BoardRun } from "@/server/views/run-board";
import { dayName } from "../DayColumns";
import { ProcessIcon } from "../ProcessIcon";
import { STEP_ICONS } from "../steps";

const STATE_WORDS = { done: "Done", current: "Next", waiting: "Waits for a person", failed: "Failed", ahead: "", skipped: "" };

/** One run at a glance: how long it took, how it ended, and who did each step. */
export function RunPanel({ run: { id, claimId, workflowId, workflowTitle, result, how, waits, tookMs, createdAt, day, marks }, today }: { run: BoardRun; today: string }) {
  return (
    <section className="card panel" aria-label="The chosen run" aria-live="polite">
      <header><h2><ProcessIcon id={workflowId} /> {workflowTitle}</h2></header>
      <div className="slab">
        <p><b>{how === "moving" || waits ? "Open for" : "Took"}</b> <span>{claimId}</span></p>
        <strong>{formatTook(tookMs)}</strong>
        <p><em>{dayName(day, today)}</em> <span><Timer /> {formatTime(createdAt)}</span></p>
      </div>
      <p className="panel-finding">{result}</p>
      <ol className="panel-list">
        {marks.map((mark) => <li key={mark.id} data-state={mark.state}>{STEP_ICONS[mark.kind]}<span>{mark.title}</span><small>{STATE_WORDS[mark.state]}</small></li>)}
      </ol>
      <div className="panel-end"><Link className="btn" href={`/runs/${id}`}>See the whole run <ArrowUpRight /></Link></div>
    </section>
  );
}
