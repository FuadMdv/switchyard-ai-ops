import type { Workflows } from "@/server/views/workflows";
import { STEP_ICONS } from "../steps";

type Step = Workflows["workflows"][number]["steps"][number];

const KIND_WORDS = { ai: "Claude", tool: "Tool", condition: "Our code", approval: "A person", end: "The end" };

/** The whole process as a table: who does each step, what comes after it, and how many runs stand there now. */
export function StepTable({ steps }: { steps: Step[] }) {
  const titleOf = (id: string) => steps.find((step) => step.id === id)!.title;
  // The ends are named in the "Then" column, so they need no rows of their own.
  const rows = steps.filter(({ kind }) => kind !== "end");
  return (
    <table className="step-table">
      <thead><tr><th>Step</th><th>Who does it</th><th>Then</th><th>Here now</th></tr></thead>
      <tbody>
        {rows.map(({ id, title, kind, next, runsHere }) => (
          <tr key={id} data-kind={kind}>
            <td><span>{STEP_ICONS[kind]} {title}</span></td>
            <td>{KIND_WORDS[kind]}</td>
            <td>{next.map(({ label, to }) => <p key={to}>{label && <b>{label}: </b>}{titleOf(to)}</p>)}</td>
            <td data-busy={runsHere > 0 || undefined}>{runsHere}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
