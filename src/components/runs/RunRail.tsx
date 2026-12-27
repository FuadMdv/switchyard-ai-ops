"use client";

import { Check, CircleAlert, LoaderCircle, UserCheck } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { STEP_ICONS } from "../steps";

export type Stop = {
  id: string;
  title: string;
  kind: keyof typeof STEP_ICONS;
  state: "done" | "current" | "waiting" | "failed" | "ahead";
  /** A wait, a failure or the way the run took. Otherwise the time the step was done. */
  note: string | null;
};

const STATE_ICONS = { done: <Check />, current: <LoaderCircle />, waiting: <UserCheck />, failed: <CircleAlert />, ahead: null };

type RunRailProps = { stops: Stop[]; firstOpen: string; panels: Record<string, ReactNode> };

/** The run as one line of track. It is lit as far as the run came, and every stop opens under it. */
export function RunRail({ stops, firstOpen, panels }: RunRailProps) {
  const [openId, setOpenId] = useState(firstOpen);
  return (
    <>
      <ol className="rail" aria-label="Steps" style={{ "--stops": stops.length } as CSSProperties}>
        {stops.map(({ id, title, kind, state, note }, i) => (
          <li key={id} data-state={state} style={{ "--turn": i } as CSSProperties}>
            <button aria-pressed={id === openId} onClick={() => setOpenId(id)}>
              <i>{STATE_ICONS[state] ?? STEP_ICONS[kind]}</i>
              <span>{title}</span>
              {note && <small>{note}</small>}
            </button>
          </li>
        ))}
      </ol>
      <div key={openId} className="stop-open">{panels[openId]}</div>
    </>
  );
}
