"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatDay, formatMinutes, formatTime, formatTook } from "@/lib/words";
import type { Home } from "@/server/views/home";
import type { BoardRun } from "@/server/views/run-board";
import { ProcessIcon } from "../ProcessIcon";
import { StepMarks } from "../runs/StepMarks";

const ROWS = 6;

type RunListProps = { home: Home; openRunId?: string; onPayment: (runId: string) => void };

/** The runs by who has them now, each with its way: the step where it stands is orange. A payment opens in the card beside the list. */
export function RunList({ home: { today, runs, waiting, payments }, openRunId, onPayment }: RunListProps) {
  const tabs = [
    { label: "Waiting for a person", runs: waiting },
    { label: "Claude is working", runs: runs.filter(({ how }) => how === "moving") },
    { label: "Finished alone", runs: runs.filter(({ how }) => how === "alone") },
  ];
  const [tab, setTab] = useState(waiting.length ? 0 : 1);
  const minutesLeft = (runId: string) => payments.find((payment) => payment.runId === runId)?.minutesLeft;

  function timeOf(run: BoardRun): string {
    const minutes = minutesLeft(run.id);
    if (minutes != null) return `${formatMinutes(minutes)} left`;
    if (run.how === "alone") return run.day === today ? formatTime(run.updatedAt) : formatDay(run.updatedAt);
    return `for ${formatTook(run.tookMs)}`;
  }

  return (
    <section className="card run-list">
      <header>
        <div className="tabs" role="group" aria-label="Which runs">
          {tabs.map(({ label, runs: { length } }, i) => <button key={label} aria-pressed={i === tab} onClick={() => setTab(i)}>{label} <span>{length}</span></button>)}
        </div>
        <Link className="more" href="/runs">All runs <ChevronRight /></Link>
      </header>
      <ul>
        {tabs[tab].runs.slice(0, ROWS).map((run) => {
          const content = (
            <>
              <i><ProcessIcon id={run.workflowId} /></i>
              <span><b>{run.result}</b><small>{run.workflowTitle}, {run.claimId}</small></span>
              <StepMarks marks={run.marks} />
              <time>{timeOf(run)}</time>
            </>
          );
          return (
            <li key={run.id}>
              {minutesLeft(run.id) == null
                ? <Link href={`/runs/${run.id}`}>{content}</Link>
                : <button aria-pressed={run.id === openRunId} onClick={() => onPayment(run.id)}>{content}</button>}
            </li>
          );
        })}
      </ul>
      {tabs[tab].runs.length === 0 && <p>Nothing here now</p>}
    </section>
  );
}
