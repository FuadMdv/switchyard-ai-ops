import { claudeProvider } from "@/ai/claude";
import { recordedProvider } from "@/ai/recorded";
import { recordings } from "@/ai/recordings";
import { summarize } from "@/evals/compare";
import { datasets } from "@/evals/datasets";
import { runEval } from "@/evals/run-eval";
import { NOW } from "@/lib/clock";
import { toDollars } from "@/lib/pricing";
import { PROMPT_IDS, type ModelId } from "@/lib/types";
import { promptVersions } from "@/prompts/versions";
import { measureCalls } from "./measure";

/** What is in use at the end of the example history. `npm run eval -- --live` asks Claude and needs a key. */
const IN_USE: Record<(typeof PROMPT_IDS)[number], { version: number; model: ModelId }> = {
  "notice-reader": { version: 2, model: "claude-sonnet-5-6" },
  "coverage-reader": { version: 1, model: "claude-opus-5-6" },
  "estimate-reviewer": { version: 2, model: "claude-opus-5-6" },
  "letter-writer": { version: 2, model: "claude-sonnet-5-6" },
};

const isLive = process.argv.includes("--live");
if (isLive && !process.env.ANTHROPIC_API_KEY) {
  console.error("Set ANTHROPIC_API_KEY to ask Claude. Without --live the recorded answers are used.");
  process.exit(1);
}
// Before the client is made: it keeps the fetch it finds.
const save = isLive ? measureCalls() : null;
const models = isLive ? claudeProvider() : recordedProvider(recordings);

let asked = 0;
const failed: string[] = [];
for (const promptId of PROMPT_IDS) {
  const { version, model } = IN_USE[promptId];
  const prompt = promptVersions.find((item) => item.promptId === promptId && item.version === version)!;
  const run = await runEval(models, { id: "cli", dataset: datasets[promptId], prompt, model, startedBy: "cli", at: NOW });
  const { passed, total, costNanos } = summarize(run);
  asked += total;
  console.log(`\n${promptId} v${version} on ${model}: ${passed} of ${total}, $${toDollars(costNanos).toFixed(4)}`);
  for (const { caseId, passed: isPassed, checks } of run.results) {
    if (!isPassed) failed.push(`${promptId}: ${caseId}`);
    const problems = checks.filter((check) => !check.passed).map(({ name, detail }) => `\n     ${name}: ${detail}`);
    console.log(`  ${isPassed ? "ok  " : "FAIL"} ${caseId}${problems.join("")}`);
  }
}
console.log(isLive ? "\nLive answers from Claude." : "\nRecorded answers, written by hand. They test our code, not the model.");
await save?.({ passed: asked - failed.length, total: asked, failed });
process.exit(failed.length ? 1 : 0);
