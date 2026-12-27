import type { HowItWent, RunBoard } from "@/server/views/run-board";
import "./day-columns.css";

type DayColumnsProps = Pick<RunBoard, "days" | "runs" | "today"> & {
  /** The most runs on one day before any filter, so the scale stays the same. */
  busiest: number;
  shown: string | null;
  onShow: (day: string | null) => void;
};

const noon = (day: string) => new Date(`${day}T12:00:00Z`);
const longFormat = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
const shortFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const shortDay = (day: string) => shortFormat.format(noon(day));
export const dayName = (day: string, today: string) => (day === today ? "Today" : longFormat.format(noon(day)));

/** From the top of a column to its bottom. */
const PARTS: { how: HowItWent; words: string }[] = [
  { how: "person", words: "needed a person" },
  { how: "moving", words: "still working" },
  { how: "alone", words: "finished alone" },
];
const MOST_LINES = 4;

/** One column a day: finished alone at the bottom, needed a person on top. A press picks the day. */
export function DayColumns({ days, runs, busiest, today, shown, onShow }: DayColumnsProps) {
  const step = Math.max(1, Math.ceil(busiest / MOST_LINES));
  const top = step * Math.max(1, Math.ceil(busiest / step));
  const lines = Array.from({ length: top / step + 1 }, (_, index) => index * step);

  return (
    <div className="columns">
      <div className="columns-scale" aria-hidden>
        {lines.map((value) => <span key={value} style={{ bottom: `${(value / top) * 100}%` }}>{value}</span>)}
      </div>
      {days.map((day) => {
        const own = runs.filter((run) => run.day === day);
        const parts = PARTS.map((part) => ({ ...part, count: own.filter(({ how }) => how === part.how).length })).filter(({ count }) => count > 0);
        const says = parts.map(({ count, words }) => `${count} ${words}`).join(", ") || "no runs";
        return (
          <button key={day} aria-pressed={shown === day} aria-label={`${dayName(day, today)}: ${says}`} title={says} onClick={() => onShow(shown === day ? null : day)}>
            <span className="column">
              {parts.map(({ how, count }) => <i key={how} data-how={how} style={{ height: `${(count / top) * 100}%` }} />)}
            </span>
            {/* On a phone only the first day, the Mondays and today have room for a date. */}
            <small data-main={day === days[0] || day === today || noon(day).getUTCDay() === 1 || undefined}>{day === today ? "Today" : shortDay(day)}</small>
          </button>
        );
      })}
    </div>
  );
}

/** What the colors mean. */
export function ColumnsKey({ runs }: Pick<RunBoard, "runs">) {
  return (
    <ul className="columns-key">
      <li><i data-how="alone" /> Finished alone</li>
      <li><i data-how="person" /> Needed a person</li>
      {runs.some(({ how }) => how === "moving") && <li><i data-how="moving" /> Still working</li>}
    </ul>
  );
}
