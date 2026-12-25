"use client";

import { useState, type ReactNode } from "react";
import { formatCost } from "@/lib/words";
import { shareOut } from "./share-out";

export type SpendGroup = { id: string; icon?: ReactNode; title: string; note?: string; dollars: number; refusedDollars: number };
type SpendSharesProps = { views: { id: string; label: string; groups: SpendGroup[] }[]; totalDollars: number };

/** Amounts are shown in tenths of a cent. */
const SMALLEST_DOLLARS = 0.001;

/** The bill split three ways, with a bar and a price for each part. */
export function SpendShares({ views, totalDollars }: SpendSharesProps) {
  const [viewId, setView] = useState(views[0].id);
  const { groups } = views.find(({ id }) => id === viewId)!;
  // Shared out in whole tenths and whole percents, so both columns add up to the total.
  const tenths = shareOut(groups.map(({ dollars }) => dollars), Math.round(totalDollars / SMALLEST_DOLLARS));
  const most = Math.max(...tenths);
  const percents = shareOut(groups.map(({ dollars }) => dollars), 100);

  return (
    <div className="spend">
      <div className="tabs" role="group" aria-label="Split by">
        {views.map(({ id, label }) => <button key={id} aria-pressed={id === viewId} onClick={() => setView(id)}>{label}</button>)}
      </div>
      <ul>
        {groups.map((group, index) => (
          <li key={group.id}>
            <div>
              <span>{group.icon} {group.title}</span>
              <span className="share"><i style={{ width: `${(tenths[index] / most) * 100}%` }} /></span>
              <small>{[group.note, group.refusedDollars > 0 && `${formatCost(group.refusedDollars)} for refused answers`].filter(Boolean).join(", ")}</small>
              <span>{percents[index]}%</span>
              <b>{formatCost(tenths[index] * SMALLEST_DOLLARS)}</b>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
