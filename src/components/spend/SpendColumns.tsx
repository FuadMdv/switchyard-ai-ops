"use client";

import { ReceiptText } from "lucide-react";
import { useState, type ReactNode } from "react";
import { formatCost } from "@/lib/words";
import { shareOut } from "./share-out";
import "../day-columns.css";

type Group = { id: string; icon?: ReactNode; title: string; note: string };
type View = { id: string; label: string; groups: Group[] };
type Day = { id: string; label: string; dollarsOf: Record<string, number> };

/** Amounts are shown in tenths of a cent, shared out so that the parts always add up to the total. */
const SMALLEST_DOLLARS = 0.001;
const inTenths = (amounts: number[]) => shareOut(amounts, Math.round(sum(amounts) / SMALLEST_DOLLARS)).map((tenths) => tenths * SMALLEST_DOLLARS);
const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + amount, 0);
const STEP_DOLLARS = 0.02;

/** The bill by day, each column split by process or by model. A press on a day shows that day alone. */
export function SpendColumns({ views, days, children }: { views: View[]; days: Day[]; /** The figures above the chart. */ children: ReactNode }) {
  const [viewId, setView] = useState(views[0].id);
  const [dayId, setDay] = useState<string | null>(null);
  const { groups } = views.find(({ id }) => id === viewId)!;
  const shownDays = days.filter(({ id }) => dayId === null || id === dayId);
  const chosen = days.find(({ id }) => id === dayId);
  const amounts = inTenths(groups.map(({ id }) => sum(shownDays.map(({ dollarsOf }) => dollarsOf[id]))));

  const totalOf = ({ dollarsOf }: Day) => sum(groups.map(({ id }) => dollarsOf[id]));
  const top = Math.ceil(Math.max(...days.map(totalOf)) / STEP_DOLLARS) * STEP_DOLLARS;
  const lines = Array.from({ length: Math.round(top / STEP_DOLLARS) + 1 }, (_, index) => index * STEP_DOLLARS);

  return (
    <div className="board spend">
      <div className="board-work">
        {children}
      <section className="card spend-days">
        <header>
        <h2>Cost by day</h2>
        <div className="tabs" role="group" aria-label="Split by">
          {views.map(({ id, label }) => <button key={id} aria-pressed={id === viewId} onClick={() => setView(id)}>{label}</button>)}
        </div>
        </header>
        <div className="columns">
          <div className="columns-scale" aria-hidden>{lines.map((value) => <span key={value} style={{ bottom: `${(value / top) * 100}%` }}>{formatCost(value)}</span>)}</div>
          {days.map((day) => (
            <button key={day.id} aria-pressed={day.id === dayId} aria-label={`${day.label}: ${formatCost(totalOf(day))}`} title={formatCost(totalOf(day))} onClick={() => setDay(day.id === dayId ? null : day.id)}>
              <span className="column">
                {groups.map(({ id }, index) => day.dollarsOf[id] > 0 && <i key={id} data-part={index} style={{ height: `${(day.dollarsOf[id] / top) * 100}%` }} />).reverse()}
              </span>
              <small data-main={day === days[0] || day === days.at(-1) || undefined}>{day.label}</small>
            </button>
          ))}
        </div>
      </section>
      </div>
      <div className="board-side">
        <section className="card panel spend-parts" aria-live="polite">
          <header><h2><ReceiptText /> Where it goes</h2></header>
          <div className="slab">
            <p><b>{chosen?.label ?? "Two weeks"}</b> <span>{viewId === "process" ? `${groups.length} processes` : `${groups.length} models`}</span></p>
            <strong>{formatCost(sum(amounts))}</strong>
          </div>
          <ul>
            {groups.map(({ id, icon, title, note }, index) => (
              <li key={id}><i data-part={index}>{icon}</i><span>{title}<small>{note}</small></span><b>{formatCost(amounts[index])}</b></li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
