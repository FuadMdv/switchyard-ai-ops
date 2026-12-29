import { claudeProvider } from "@/ai/claude";
import type { ModelProvider } from "@/ai/model-provider";
import { recordedProvider } from "@/ai/recorded";
import { recordings } from "@/ai/recordings";
import { mayCallClaude } from "@/lib/claude-limit";

export const hasApiKey = () => Boolean(process.env.ANTHROPIC_API_KEY);

export function chooseModels(): ModelProvider {
  const recorded = recordedProvider(recordings);
  if (!hasApiKey()) return recorded;
  const claude = claudeProvider();
  // Past the daily limit the recorded answers take over. Each answer says where it came from.
  return { source: "live", ask: async (request) => ((await mayCallClaude()) ? claude : recorded).ask(request) };
}
