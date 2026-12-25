"use client";

import { Banknote, FilePen, FileSearch, ShieldCheck, Wrench } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { Tool } from "@/server/views/workflows";

type ShownTool = Omit<Tool, "inputSchema" | "allowedIn"> & { allowedIn: string[]; inputs: string[] };

const TOOL_ICONS: Record<string, ReactNode> = { issue_payment: <Banknote />, draft_letter: <FilePen />, look_up_claim: <FileSearch />, look_up_policy: <ShieldCheck /> };
const REACH_WORDS = { reads: "Only reads", writes: "Writes a draft", pays: "Moves money" };
const reachOf = ({ readOnly, destructive }: ShownTool) => (destructive ? "pays" : readOnly ? "reads" : "writes");

/** What the AI can touch. The open tool shows how its calls went. */
export function ToolList({ tools }: { tools: ShownTool[] }) {
  const [openName, setOpen] = useState(tools[0].name);
  return (
    <ul className="tools">
      {tools.map((tool) => {
        const isOpen = tool.name === openName;
        const reach = reachOf(tool);
        return (
          <li key={tool.name} data-open={isOpen || undefined}>
            <button aria-expanded={isOpen} onClick={() => setOpen(tool.name)}>
              <h2>{TOOL_ICONS[tool.name] ?? <Wrench />} {tool.title}</h2>
              <span data-reach={reach}>{REACH_WORDS[reach]}</span>
            </button>
            {isOpen && (
              <div>
                <p>{tool.description}</p>
                <div className="calls">
                  <p><b>{tool.calls}</b> calls</p>
                  {tool.failedCalls > 0 && <p><b>{tool.failedCalls}</b> failed</p>}
                </div>
                <dl>
                  <div><dt>Used by</dt><dd>{tool.allowedIn.join(", ")}</dd></div>
                  <div><dt>Must be given</dt><dd>{tool.inputs.join(", ")}</dd></div>
                  {tool.failedIn.length > 0 && <div><dt>Failed in</dt><dd>{tool.failedIn.map(({ runId, times }) => <Link key={runId} href={`/runs/${runId}`}>{runId}{times > 1 && `, ${times} times`}</Link>)}</dd></div>}
                </dl>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
