import { describe, expect, it } from "vitest";
import { retryDelay } from "@/engine/backoff";
import { needsApproval } from "@/engine/approval-policy";
import { actionsFor, canApply, isOver, nextStatus } from "@/engine/run-states";
import { officeDay } from "@/lib/clock";
import { costNanos, fromDollars, highestCostNanos, priceListOn } from "@/lib/pricing";
import { redact } from "@/lib/redact";
import { RUN_STATUSES } from "@/lib/types";
import { workflows } from "@/workflows";
import { definitionProblems } from "@/workflows/definition";
import { payableAmount } from "@/workflows/payable";
import { claimById } from "@/server/seed/claims";
import { policies } from "@/server/seed/policies";

const usage = (inputTokens: number, outputTokens: number, cacheReadTokens = 0, cacheWriteTokens = 0) => ({ inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens });

describe("prices", () => {
  it("match the worked example on the official page", () => {
    // 50,000 in and 15,000 out on Opus 5.6 is $0.20 + $0.30. With 40,000 from cache it is $0.04 + $0.008 + $0.30.
    expect(costNanos("claude-opus-5-6", usage(50_000, 15_000), "2026-12-23")).toBe(fromDollars(0.5));
    expect(costNanos("claude-opus-5-6", usage(10_000, 15_000, 40_000), "2026-12-23")).toBe(fromDollars(0.348));
  });
  it("switch to the long-prompt rate only past 100,000 tokens, cache included", () => {
    expect(costNanos("claude-haiku-5-5", usage(100_000, 0), "2026-12-23")).toBe(fromDollars(0.01));
    expect(costNanos("claude-haiku-5-5", usage(100_001, 0), "2026-12-23")).toBe(100_001 * 500);
    expect(costNanos("claude-haiku-5-5", usage(1, 0, 100_000), "2026-12-23")).toBe(500 + 100_000 * 50);
  });
  it("do not exist before the first list", () => {
    expect(() => priceListOn("2026-11-30")).toThrow("No price list");
  });
  it("are never lower than the bound set aside before a call", () => {
    const characters = 7_000;
    expect(highestCostNanos("claude-sonnet-5-6", characters, 1_000, "2026-12-23")).toBeGreaterThan(
      costNanos("claude-sonnet-5-6", usage(characters / 3.5, 1_000), "2026-12-23"),
    );
  });
});

describe("retry delay", () => {
  it("doubles, keeps half of it random and stops growing", () => {
    expect([1, 2, 3].map((attempt) => retryDelay(attempt, () => 0))).toEqual([1000, 2000, 4000]);
    expect(retryDelay(1, () => 0.5)).toBe(1500);
    expect(retryDelay(30, () => 0.999)).toBeLessThanOrEqual(300_000);
  });
  it("never undercuts what the other side asked for", () => {
    expect(retryDelay(1, () => 0, 60_000)).toBe(60_000);
  });
});

describe("run states", () => {
  it("refuse a signal that does not belong", () => {
    expect(() => nextStatus("completed", "claim")).toThrow();
    expect(() => nextStatus("queued", "approve")).toThrow();
    expect(canApply("dead_letter", "requeue")).toBe(true);
  });
  it("offer a way forward from every state that is not over", () => {
    for (const status of RUN_STATUSES) expect(isOver(status) || actionsFor(status).includes("cancel")).toBe(true);
    expect(RUN_STATUSES.filter(isOver)).toEqual(["completed", "rejected", "canceled"]);
  });
});

describe("workflow definitions", () => {
  it.each(workflows.map((workflow) => [workflow.id, workflow] as const))("%s has no mistakes", (_id, workflow) => {
    expect(definitionProblems(workflow)).toEqual([]);
  });
  it("catch loops, dead ends and tools that are not allowed", () => {
    const [workflow] = workflows;
    const steps = workflow.steps.map((step) => (step.id === "read-notice" ? { ...step, next: "look-up-claim" } : step));
    const problems = definitionProblems({ ...workflow, steps, allowedTools: [] }).join("\n");
    expect(problems).toContain("circle");
    expect(problems).toContain("can never be reached");
    expect(problems).toContain("not allowed");
  });
});

describe("redaction", () => {
  it("removes secrets and personal data at any depth", () => {
    const text = JSON.stringify(redact({
      customerName: "Colleen Marsh",
      payoutAccount: "acct-1",
      nested: [{ apiKey: "abc", note: "Write to a.b@mail.example or use sk-ant-abc123, card 4242 4242 4242 4242" }],
      body: "Dear Colleen",
    }));
    for (const leaked of ["Colleen", "acct-1", "abc", "mail.example", "4242"]) expect(text).not.toContain(leaked);
  });
  it("keeps amounts, ids and token counts", () => {
    const data = { claimId: "PB-4401", amountCents: 403_000, usage: { inputTokens: 12 }, at: "2026-12-23T15:30:00.000Z" };
    expect(redact(data)).toEqual(data);
  });
});

describe("payments", () => {
  const policy = policies.find(({ policyNumber }) => policyNumber === "HO-70148")!;
  it("leave out held lines and take the wind deductible", () => {
    const held = [{ line: 4, reason: "unrelated" as const, note: "" }];
    expect(payableAmount(claimById("PB-4402"), policy, held)).toEqual({ estimateCents: 1_043_000, heldCents: 215_000, deductibleCents: 200_000, payableCents: 628_000 });
  });
  it("are never negative and never over the policy limit", () => {
    expect(payableAmount(claimById("PB-4413"), policy, []).payableCents).toBe(0);
    expect(payableAmount(claimById("PB-4402"), { ...policy, limitCents: 300_000 }, []).payableCents).toBe(100_000);
  });
  it("need a person only over the limit, and always when the amount is unreadable", () => {
    expect(needsApproval("issue_payment", { amountCents: 500_000 })).toBeNull();
    expect(needsApproval("issue_payment", { amountCents: 500_001 })).toContain("$5,000.01");
    expect(needsApproval("issue_payment", { amountCents: "1" })).not.toBeNull();
  });
});

it("counts days by the clock in Ohio", () => {
  expect(officeDay("2026-12-23T04:59:59Z")).toBe("2026-12-22");
  expect(officeDay("2026-12-23T05:00:00Z")).toBe("2026-12-23");
});
