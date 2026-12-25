import type { ModelProvider } from "@/ai/model-provider";
import { RetryableError } from "@/engine/errors";
import type { ManualClock } from "@/lib/clock";
import type { PromptId } from "@/lib/types";
import { ToolFailure } from "@/mcp/company-records";
import type { CallHooks } from "@/mcp/company-server";

type ToolFault = { tool: string; claimId: string; when: "before" | "after"; times: number; code: string; message: string };
type ModelFault = { promptId: PromptId; claimId: string; times: number; message: string; retryAfterMs: number };

/** What went wrong in these two weeks. The engine meets these the way it would meet real ones. */
const toolFaults: ToolFault[] = [
  // The money left, but the answer got lost on the way back.
  { tool: "issue_payment", claimId: "PB-4407", when: "after", times: 1, code: "timeout", message: "No answer from the payment service in 20 seconds" },
  { tool: "issue_payment", claimId: "PB-4409", when: "before", times: 4, code: "unavailable", message: "The payment service is not available" },
  { tool: "look_up_claim", claimId: "PB-4408", when: "before", times: 1, code: "unavailable", message: "The claims system is restarting" },
  { tool: "draft_letter", claimId: "PB-4405", when: "before", times: 2, code: "unavailable", message: "The letter store is not available" },
];
const modelFaults: ModelFault[] = [
  { promptId: "coverage-reader", claimId: "PB-4402", times: 2, message: "Claude is busy (529)", retryAfterMs: 0 },
  { promptId: "notice-reader", claimId: "PB-4417", times: 1, message: "Claude is busy (429)", retryAfterMs: 240_000 },
];

export function seedFaults(clock: ManualClock) {
  const tools = structuredClone(toolFaults);
  const models = structuredClone(modelFaults);

  function breakTool(when: ToolFault["when"], tool: string, args: Record<string, unknown>) {
    const fault = tools.find((item) => item.when === when && item.tool === tool && item.claimId === args.claimId && item.times > 0);
    if (!fault) return;
    fault.times--;
    if (fault.code === "timeout") clock.advance(20_000);
    throw new ToolFailure(fault.code, fault.message, true);
  }

  const hooks: CallHooks = {
    before(tool, args) {
      clock.advance(180);
      breakTool("before", tool, args);
    },
    after: (tool, args) => breakTool("after", tool, args),
  };

  /** Moves the clock by the time each answer took, and fails when the script says so. */
  const wrapModels = (provider: ModelProvider): ModelProvider => ({
    source: provider.source,
    async ask(request) {
      const fault = models.find(({ promptId, claimId, times }) => promptId === request.promptId && claimId === request.subject && times > 0);
      if (fault) {
        fault.times--;
        clock.advance(600);
        throw new RetryableError(fault.message, fault.retryAfterMs);
      }
      const answer = await provider.ask(request);
      clock.advance(answer.latencyMs);
      return answer;
    },
  });

  return { hooks, wrapModels };
}
