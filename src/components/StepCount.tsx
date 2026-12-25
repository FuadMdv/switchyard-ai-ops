import type { StepState } from "@/server/views/runs";

/** How far a run got. A finished one says how many steps it took. */
export function StepCount({ marks }: { marks: StepState[] }) {
  const done = marks.filter((state) => state === "done").length;
  return <span className="steps">{done === marks.length ? `${done} steps` : `${done} of ${marks.length} steps`}</span>;
}
