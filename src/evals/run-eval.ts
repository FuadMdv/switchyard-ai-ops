import { ask } from "@/ai/ask";
import type { ModelProvider } from "@/ai/model-provider";
import type { CaseResult, EvalRun, ModelId, PromptVersion } from "@/lib/types";
import type { PromptTask } from "@/prompts/task";
import { promptTasks } from "@/prompts/tasks";
import { casesOn, check, datasetChecksum, type AnyDataset } from "./dataset";

type EvalRequest = { id: string; dataset: AnyDataset; prompt: PromptVersion; model: ModelId; startedBy: string; at: string };

/**
 * Asks every question once and grades the answers. If the model cannot be reached the whole eval stops: a half-finished
 * eval would look like a bad result.
 */
export async function runEval(models: ModelProvider, { id, dataset, prompt, model, startedBy, at }: EvalRequest): Promise<EvalRun> {
  const task = promptTasks[prompt.promptId] as unknown as PromptTask<unknown, unknown>;
  const results: CaseResult[] = [];
  for (const { id: caseId, input, expected, subject } of casesOn(dataset, at)) {
    const { output, problems, usage, costNanos, latencyMs } = await ask(models, { task, prompt, model, input, subject, now: at });
    // The same rules that guard a real run come first, then the comparison with the known answer.
    const checks = [check("allowed to use", problems.length === 0, problems.join("; "))];
    if (output !== null) checks.push(...dataset.grade(output, expected));
    results.push({ caseId, passed: checks.every(({ passed }) => passed), checks, output, usage, costNanos, latencyMs });
  }
  return {
    id,
    promptId: prompt.promptId,
    promptVersion: prompt.version,
    promptChecksum: prompt.checksum,
    model,
    datasetChecksum: datasetChecksum(dataset, at),
    source: models.source,
    startedBy,
    at,
    results,
  };
}
