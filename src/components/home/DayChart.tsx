import { useState } from "react";
import { dayName, shortDay } from "@/components/DayColumns";
import type { Home } from "@/server/views/home";
import type { BoardRun } from "@/server/views/run-board";

const KINDS: { name: string; holds: (run: BoardRun) => boolean }[] = [
  { name: "All", holds: () => true },
  { name: "Finished alone", holds: ({ how }) => how === "alone" },
  { name: "Needed a person", holds: ({ how }) => how === "person" },
];

type DayChartProps = Pick<Home, "days" | "runs" | "today"> & { shown: string | null; onShow: (day: string | null) => void };

/** Runs by day in gray, one day lit. A press on a column lists the runs of that day under the chart. */
export function DayChart({ days, runs, today, shown, onShow }: DayChartProps) {
  const [kind, setKind] = useState(KINDS[0]);
  const counted = days.map((day) => ({ day, count: runs.filter((run) => run.day === day && kind.holds(run)).length }));
  const busiest = Math.max(1, ...counted.map(({ count }) => count));
  // Until a day is picked, the busiest one is lit.
  const lit = shown ?? counted.findLast(({ count }) => count === busiest)?.day;
  const top = Math.ceil((busiest + 1) / 2) * 2;

  return (
    <section className="card day-chart">
      <header>
        <h2>Runs by day</h2>
        <div className="tabs">{KINDS.map((each) => <button key={each.name} aria-pressed={each === kind} onClick={() => setKind(each)}>{each.name}</button>)}</div>
      </header>
      <div className="day-bars">
        <div className="day-scale" aria-hidden>{[top, top / 2, 0].map((value) => <span key={value}>{value}</span>)}</div>
        {counted.map(({ day, count }) => (
          <button key={day} aria-pressed={day === lit} aria-label={`${dayName(day, today)}: ${count} runs`} onClick={() => onShow(shown === day ? null : day)}>
            <span><i style={{ height: `${(count / top) * 100}%` }}><b>{count}</b></i></span>
            <small>{day === today ? "Today" : shortDay(day)}</small>
          </button>
        ))}
      </div>
    </section>
  );
}
