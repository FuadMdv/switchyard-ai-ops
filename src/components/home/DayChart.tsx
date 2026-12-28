import { useState } from "react";
import { Bars } from "@/components/Bars";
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

  return (
    <section className="card bar-chart">
      <header>
        <h2>Runs by day</h2>
        <div className="tabs">{KINDS.map((each) => <button key={each.name} aria-pressed={each === kind} onClick={() => setKind(each)}>{each.name}</button>)}</div>
      </header>
      <Bars
        bars={counted.map(({ day, count }) => ({ id: day, label: day === today ? "Today" : shortDay(day), count, says: `${dayName(day, today)}: ${count} runs` }))}
        litId={lit} onPress={(day) => onShow(shown === day ? null : day)}
      />
    </section>
  );
}
