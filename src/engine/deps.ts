import type { ModelProvider } from "@/ai/model-provider";
import type { Clock } from "@/lib/clock";
import type { Random } from "@/lib/random";
import type { ToolGateway } from "@/mcp/tool-gateway";
import type { Store } from "@/store/store";
import type { Workflow } from "@/workflows/definition";

/** Everything the engine needs from outside. Tests pass a manual clock and a seeded random. */
export type EngineDeps = {
  store: Store;
  clock: Clock;
  random: Random;
  models: ModelProvider;
  tools: ToolGateway;
  workflows: readonly Workflow[];
  newId(kind: "run" | "task" | "call" | "approval" | "release" | "eval"): string;
};
