import type { EstimateReading } from "@/prompts/tasks/estimate-reviewer";
import type { PromptRecordings } from "../recorded";

const allFit = (summary: string): EstimateReading => ({ held: [], summary });

const answers = {
  "PB-4401": allFit("All four lines are in the kitchen and hallway, where the water went."),
  "PB-4402": {
    held: [{ line: 4, reason: "unrelated", note: "The wind damaged the back slope. The notice says nothing about gutters." }],
    summary: "The roof and bedroom lines fit. The gutters need a second look.",
  },
  "PB-4403": {
    held: [{ line: 3, reason: "duplicate", note: "The bathroom has one skylight and line 2 already replaces it." }],
    summary: "Siding, one skylight and paint fit the hail damage. The skylight is listed twice.",
  },
  "PB-4405": {
    held: [{ line: 6, reason: "upgrade", note: "Line 2 already replaces the laminate counters. Quartz is better than what was there." }],
    summary: "The fire and smoke lines fit. The quartz counters are an upgrade.",
  },
  "PB-4407": allFit("The porch and tree lines fit the damage."),
  "PB-4409": allFit("Both lines are for the laundry room floor."),
  "PB-4411": allFit("Every line is a part the surge could reach."),
  "PB-4412": allFit("The rooms match the ones the customer named."),
  "PB-4413": allFit("Three panels were knocked down and three are being replaced."),
  "PB-4414": allFit("All lines are for the finished basement."),
  "PB-4416": {
    held: [{ line: 3, reason: "duplicate", note: "Line 2 already replaces the front and side gutters." }],
    summary: "The roof and one set of gutters fit. The gutters are listed twice.",
  },
  "estimate-drying-days": {
    held: [{ line: 2, reason: "quantity", note: "Thirty days of drying is far more than a wet bath mat needs." }],
    summary: "The tiles fit. The drying time does not.",
  },
} satisfies Record<string, EstimateReading>;

export const estimateRecordings: PromptRecordings = {
  versions: [1, 2],
  answers,
  variants: {
    // Version 1 never mentioned repeated lines.
    "1": {
      "PB-4403": allFit("Siding, skylight and paint fit the hail damage."),
      "PB-4416": allFit("The roof and the gutters fit the hail damage."),
    },
  },
};
