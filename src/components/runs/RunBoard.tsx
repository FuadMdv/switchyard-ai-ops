"use client";

import { CircleCheckBig, LoaderCircle, UserRoundCheck, X } from "lucide-react";
import { useRef, useState } from "react";
import { formatTime } from "@/lib/words";
import type { BoardRun, RunBoard as Board } from "@/server/views/run-board";
import { ColumnsKey, DayColumns, dayName, shortDay } from "../DayColumns";
import { Figure, Figures, percentOf } from "../Figures";
import { RunPanel } from "./RunPanel";
import { RunRow } from "./RunRow";

const FILTERS: { id: string; label: string; holds: (run: BoardRun) => boolean }[] = [
  { id: "all", label: "All runs", holds: () => true },
  { id: "alone", label: "Finished alone", holds: ({ how }) => how === "alone" },
  { id: "person", label: "Needed a person", holds: ({ how }) => how === "person" },
  { id: "moving", label: "Still working", holds: ({ how }) => how === "moving" },
  { id: "waiting", label: "Waiting now", holds: ({ waits }) => waits },
  { id: "ended", label: "Rejected or canceled", holds: ({ status }) => status === "rejected" || status === "canceled" },
];
const FIRST_ROWS = 7;

/** The columns pick a day, the menu picks a kind of ending, and the chosen run opens in the panel. */
export function RunBoard({ days, runs, today, totals }: Board) {
  const [filterId, setFilter] = useState("all");
  const [day, setDay] = useState<string | null>(null);
  const [showsAll, setShowsAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const filter = FILTERS.find(({ id }) => id === filterId)!;
  const matching = runs.filter((run) => filter.holds(run) && (day === null || run.day === day));
  const shown = showsAll || day ? matching : matching.slice(0, FIRST_ROWS);
  const open = matching.find(({ id }) => id === openId) ?? matching[0];
  const busiest = Math.max(1, ...days.map((each) => runs.filter((run) => run.day === each).length));

  function openRun(id: string) {
    setOpenId(id);
    // On a phone the panel is above the list, out of sight.
    panel.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  return (
    <div className="board">
      <div className="board-work">
        <Figures>
          <Figure icon={<CircleCheckBig />} name="Finished alone" value={totals.alone} note={percentOf(totals.alone, totals.runs)} />
          <Figure icon={<UserRoundCheck />} name="Needed a person" value={totals.person} note={percentOf(totals.person, totals.runs)} />
          <Figure icon={<LoaderCircle />} name="Still working" value={totals.moving} note="right now" />
        </Figures>
        <section className="card run-chart">
          <header><h2>Runs by day</h2><ColumnsKey runs={runs} /></header>
          <DayColumns days={days} runs={runs.filter(filter.holds)} busiest={busiest} today={today} shown={day} onShow={setDay} />
        </section>
        <section className="card rows">
          <header>
            <h2>{day ? dayName(day, today) : "Newest first"} <span>{matching.length}</span></h2>
            {day && <button className="btn" onClick={() => setDay(null)}>All days <X /></button>}
            <select className="run-filter" aria-label="Which runs" value={filterId} onChange={(event) => setFilter(event.target.value)}>
              {FILTERS.map(({ id, label, holds }) => {
                const count = runs.filter(holds).length;
                return count > 0 && <option key={id} value={id}>{label}, {count}</option>;
              })}
            </select>
          </header>
          <ul>
            {shown.map((run) => <li key={run.id}><button aria-pressed={run === open} onClick={() => openRun(run.id)}><RunRow run={run} time={run.day === today ? formatTime(run.createdAt) : shortDay(run.day)} /></button></li>)}
          </ul>
          {matching.length === 0 && <p>No such runs on this day. Pick another column or clear the day.</p>}
          {shown.length < matching.length && <button className="btn run-more" onClick={() => setShowsAll(true)}>Show all {matching.length} runs</button>}
        </section>
      </div>
      <div className="board-side" ref={panel}>{open && <RunPanel run={open} today={today} />}</div>
    </div>
  );
}
