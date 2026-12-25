import { ToolList } from "@/components/tools/ToolList";
import { capitalize, countWord } from "@/lib/words";
import { platform, toolsView, workflowsView } from "@/server";
import "./tools.css";

const INPUT_WORDS: Record<string, string> = {
  claimId: "the claim",
  policyNumber: "the policy",
  subject: "the subject",
  body: "the text",
  amountCents: "the amount",
  reason: "a reason",
  idempotencyKey: "a key, so a retry never does it twice",
};

/** What can the AI touch? */
export default async function ToolsPage() {
  const opened = await platform();
  const [tools, { workflows }] = await Promise.all([toolsView(opened), workflowsView(opened)]);
  const shown = tools.map(({ inputSchema, allowedIn, ...tool }) => ({
    ...tool,
    allowedIn: workflows.filter(({ id }) => allowedIn.includes(id)).map(({ title }) => title),
    inputs: Object.keys(inputSchema.properties ?? {}).map((input) => INPUT_WORDS[input] ?? input),
  }));
  // The one that can do harm comes first, then the ones that write.
  const byReach = shown.sort((a, b) => Number(b.destructive) - Number(a.destructive) || Number(a.readOnly) - Number(b.readOnly));
  const paying = shown.filter(({ destructive }) => destructive).length;

  return (
    <div className="page">
      <header className="page-head"><h1>{capitalize(`${countWord(paying)} of ${countWord(tools.length)} tools can move money`)}</h1></header>
      <ToolList tools={byReach} />
    </div>
  );
}
