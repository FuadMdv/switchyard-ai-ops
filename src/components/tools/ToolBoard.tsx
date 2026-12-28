"use client";

import { ArrowDown, ArrowUpRight, Banknote, CircleX, FilePen, FileSearch, PhoneCall, ShieldCheck, Wrench } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { formatDay } from "@/lib/words";
import type { Tool as ToolView } from "@/server/views/workflows";
import { Bars } from "../Bars";
import { Figure, Figures, percentOf } from "../Figures";
import { callFacts } from "./call-facts";

type Tool = ToolView & { /** The processes that may call it. */ usedBy: string[] };

const TOOL_ICONS: Record<string, ReactNode> = { issue_payment: <Banknote />, draft_letter: <FilePen />, look_up_claim: <FileSearch />, look_up_policy: <ShieldCheck /> };
const REACH_WORDS = { reads: "Only reads", writes: "Writes a draft", pays: "Moves money" };
const reachOf = ({ readOnly, destructive }: Tool) => (destructive ? "pays" : readOnly ? "reads" : "writes");

/** What the AI may use, how often it did, and what the chosen tool was given and gave back last time. */
export function ToolBoard({ tools }: { tools: Tool[] }) {
  const [openName, setOpenName] = useState(tools[0].name);
  const panel = useRef<HTMLDivElement>(null);
  const open = tools.find(({ name }) => name === openName)!;
  const calls = tools.reduce((sum, tool) => sum + tool.calls, 0);
  const failed = tools.reduce((sum, tool) => sum + tool.failedCalls, 0);

  function openTool(name: string) {
    setOpenName(name);
    // On a phone the panel is above the list, out of sight.
    panel.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  return (
    <div className="board">
      <div className="board-work">
        <Figures>
          <Figure icon={<Banknote />} name="Can move money" value={tools.filter((tool) => reachOf(tool) === "pays").length} note={`of ${tools.length} tools`} />
          <Figure icon={<PhoneCall />} name="Calls" value={calls} note="in two weeks" />
          <Figure icon={<CircleX />} name="Failed" value={failed} note={`${percentOf(failed, calls)} of calls`} />
        </Figures>
        <section className="card bar-chart tool-bars">
          <header><h2>Calls by tool</h2></header>
          <Bars bars={tools.map(({ name, title, calls: count }) => ({ id: name, label: title, count, says: `${title}: ${count} calls` }))} litId={openName} onPress={openTool} />
        </section>
        <section className="card rows">
          <header><h2>What each may do</h2></header>
          <ul>
            {tools.map((tool) => (
              <li key={tool.name}>
                <button aria-pressed={tool === open} onClick={() => openTool(tool.name)}>
                  <i>{TOOL_ICONS[tool.name] ?? <Wrench />}</i>
                  <span><b>{tool.title}</b><small>{tool.usedBy.join(", ")}</small></span>
                  <span className={reachOf(tool) === "pays" ? "accent" : "quiet"}>{REACH_WORDS[reachOf(tool)]}</span>
                  <span className="rows-end">{tool.failedCalls ? `${tool.failedCalls} failed` : "None failed"}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="board-side" ref={panel}><ToolPanel tool={open} /></div>
    </div>
  );
}

function ToolPanel({ tool: { name, title, description, lastCall, failedIn } }: { tool: Tool }) {
  const facts = lastCall && callFacts(name, lastCall);
  return (
    <section className="card panel" aria-label="The chosen tool" aria-live="polite">
      <header><h2>{TOOL_ICONS[name] ?? <Wrench />} {title}</h2></header>
      <p className="tool-does">{description}</p>
      {facts && (
        <div className="last-call">
          <Facts title="It was given" note={formatDay(lastCall.at)} facts={facts.given} />
          <ArrowDown />
          <Facts title="It gave back" facts={facts.returned} />
        </div>
      )}
      <div className="panel-end">
        {failedIn.length > 0 && <p>Failed in {failedIn.map(({ runId }, index) => <span key={runId}>{index > 0 && ", "}<Link href={`/runs/${runId}`}>{runId}</Link></span>)}</p>}
        {lastCall && <Link className="btn" href={`/runs/${lastCall.runId}`}>See the latest call <ArrowUpRight /></Link>}
      </div>
    </section>
  );
}

function Facts({ title, note, facts }: { title: string; note?: string; facts: { label: string; value: string }[] }) {
  return (
    <div className="slab">
      <p><b>{title}</b> {note && <span>{note}</span>}</p>
      <dl>{facts.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </div>
  );
}
