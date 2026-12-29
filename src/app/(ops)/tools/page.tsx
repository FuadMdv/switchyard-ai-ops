import { ToolBoard } from "@/components/tools/ToolBoard";
import { capitalize, countWord } from "@/lib/words";
import { currentPerson, platform, toolsView, workflowsView } from "@/server";
import "./tools.css";

/** What can the AI touch? */
export default async function ToolsPage() {
  const [opened] = await Promise.all([platform(), currentPerson()]);
  const [tools, { workflows }] = await Promise.all([toolsView(opened), workflowsView(opened)]);
  // The one that can do harm comes first, then the ones that write.
  const byReach = tools.toSorted((a, b) => Number(b.destructive) - Number(a.destructive) || Number(a.readOnly) - Number(b.readOnly));
  const paying = tools.filter(({ destructive }) => destructive).length;

  return (
    <div className="page">
      <header className="page-head"><h1>{capitalize(`${countWord(paying)} of ${countWord(tools.length)} tools can move money`)}</h1></header>
      <ToolBoard tools={byReach.map((tool) => ({ ...tool, usedBy: workflows.filter(({ id }) => tool.allowedIn.includes(id)).map(({ title }) => title) }))} />
    </div>
  );
}
