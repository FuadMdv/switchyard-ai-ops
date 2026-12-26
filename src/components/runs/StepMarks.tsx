import { Fragment } from "react";
import type { BoardRun } from "@/server/views/run-board";
import { STEP_ICONS } from "../steps";

/** The way of a run: a tool, Claude, our code or a person at every step. What is done is light, where it stands is orange. */
export function StepMarks({ marks }: { marks: BoardRun["marks"] }) {
  const done = marks.filter(({ state }) => state === "done").length;
  return (
    <span className="marks" role="img" aria-label={`${done} of ${marks.length} steps done`}>
      {marks.map(({ kind, state }, i) => <Fragment key={i}>{i > 0 && <i data-state={state} />}<span data-state={state}>{STEP_ICONS[kind]}</span></Fragment>)}
    </span>
  );
}
