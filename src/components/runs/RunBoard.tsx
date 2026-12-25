"use client";

import { ChartColumn, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatTime, formatTook } from "@/lib/words";
import type { BoardRun, RunBoard as Board } from "@/server/views/run-board";
import { ColumnsKey, DayColumns, dayName } from "../DayColumns";
import { ProcessIcon } from "../ProcessIcon";
import { StepCount } from "../StepCount";

const FILTERS: { id: string; label: string; holds: (run: BoardRun) => boolean }[] = [
  { id: "all", label: "All", holds: () => true },
  { id: "alone", label: "Finished alone", holds: ({ how }) => how === "alone" },
  { id: "person", label: "Needed a person", holds: ({ how }) => how === "person" },
  { id: "moving", label: "Still working", holds: ({ how }) => how === "moving" },
  { id: "waiting", label: "Waiting now", holds: ({ waits }) => waits },
  { id: "ended", label: "Rejected or canceled", holds: ({ status }) => status === "rejected" || status === "canceled" },
];
const FIRST_ROWS = 14;

/** The columns pick a day, the filters pick a kind of ending, the list shows the runs that match both. */
export function RunBoard({ days, runs, today }: Omit<Board, "totals">) {
  const [filterId, setFilter] = useState("all");
  const [day, setDay] = useState<string | null>(null);
  const [isOpen, setOpen] = useState(false);
  const filter = FILTERS.find(({ id }) => id === filterId)!;
  const matching = runs.filter((run) => filter.holds(run) && (day === null || run.day === day));
  const shown = isOpen || day ? matching : matching.slice(0, FIRST_ROWS);
  const busiest = Math.max(1, ...days.map((each) => runs.filter((run) => run.day === each).length));
  const shownDays = [...new Set(shown.map((run) => run.day))];

  return (
    <>
      <section className="card run-chart">
        <header><h2><ChartColumn /> Runs by day</h2><ColumnsKey runs={runs} /></header>
        <DayColumns days={days} runs={runs.filter(filter.holds)} busiest={busiest} today={today} shown={day} onShow={setDay} />
      </section>
      <div className="tabs run-filters" role="group" aria-label="Which runs">
        {FILTERS.map(({ id, label, holds }) => {
          const count = runs.filter(holds).length;
          return count > 0 && <button key={id} aria-pressed={id === filterId} onClick={() => setFilter(id)}>{label} <span>{count}</span></button>;
        })}
        {day && <button className="run-day" onClick={() => setDay(null)}>{dayName(day, today)} <X /></button>}
      </div>
      {shownDays.map((shownDay) => (
        <section key={shownDay} className="run-day-list">
          <h2>{dayName(shownDay, today)}</h2>
          <ul>
            {shown.filter((run) => run.day === shownDay).map((run) => (
              <li key={run.id}>
                <Link href={`/runs/${run.id}`}>
                  <ProcessIcon id={run.workflowId} />
                  <span>{run.workflowTitle}<small>{run.claimId}, {formatTime(run.createdAt)}</small></span>
                  <StepCount marks={run.marks} />
                  <span data-waits={run.waits || undefined}>{run.result}</span>
                  <span className="num">{run.how === "moving" || run.waits ? "Open" : "Took"} {formatTook(run.tookMs)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {matching.length === 0 && <p className="run-none">No such runs on this day. Pick another column or clear the day.</p>}
      {shown.length < matching.length && <button className="btn run-more" onClick={() => setOpen(true)}>Show all {matching.length} runs</button>}
    </>
  );
}
