import { ArrowRight, Banknote, FilePen, FileSearch, ShieldCheck, Wrench } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatDay } from "@/lib/words";
import type { Tool } from "@/server/views/workflows";
import { callFacts } from "./call-facts";

const TOOL_ICONS: Record<string, ReactNode> = { issue_payment: <Banknote />, draft_letter: <FilePen />, look_up_claim: <FileSearch />, look_up_policy: <ShieldCheck /> };
const REACH_WORDS = { reads: "Only reads", writes: "Writes a draft", pays: "Moves money" };
const reachOf = ({ readOnly, destructive }: Tool) => (destructive ? "pays" : readOnly ? "reads" : "writes");

/** What a tool may do, the latest call to it, and how its calls went. */
export function ToolCard({ tool, usedBy }: { tool: Tool; usedBy: string[] }) {
  const { name, title, description, lastCall, calls, failedCalls, failedIn } = tool;
  const reach = reachOf(tool);
  const facts = lastCall && callFacts(name, lastCall);
  return (
    <li className="card tool" data-reach={reach}>
      <header><h2>{TOOL_ICONS[name] ?? <Wrench />} {title}</h2><span>{REACH_WORDS[reach]}</span></header>
      <p>{description}</p>
      {facts && (
        <Link className="last-call" href={`/runs/${lastCall.runId}`} aria-label={`Latest call, ${lastCall.runId}`}>
          <Facts title="Given" facts={facts.given} />
          <ArrowRight />
          <Facts title={`Returned ${formatDay(lastCall.at)}`} facts={facts.returned} />
        </Link>
      )}
      <footer>
        <p><b>{calls}</b> calls{failedCalls > 0 && <>, <em>{failedCalls} failed</em></>}</p>
        <p>{failedIn.length > 0 ? <>Failed in {failedIn.map(({ runId }, index) => <span key={runId}>{index > 0 && ", "}<Link href={`/runs/${runId}`}>{runId}</Link></span>)}</> : usedBy.join(", ")}</p>
      </footer>
    </li>
  );
}

function Facts({ title, facts }: { title: string; facts: { label: string; value: string }[] }) {
  return (
    <span className="facts-side">
      <small>{title}</small>
      {facts.map(({ label, value }) => <span key={label}><small>{label}</small><b>{value}</b></span>)}
    </span>
  );
}
