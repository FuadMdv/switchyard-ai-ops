import type { PromptId } from "@/lib/types";
import type { AnyDataset } from "../dataset";
import { coverage } from "./coverage";
import { estimates } from "./estimates";
import { letters } from "./letters";
import { notices } from "./notices";

// Each dataset is typed on its own. The runner treats all of them the same way.
export const datasets = {
  "notice-reader": notices,
  "coverage-reader": coverage,
  "estimate-reviewer": estimates,
  "letter-writer": letters,
} as unknown as Record<PromptId, AnyDataset>;
