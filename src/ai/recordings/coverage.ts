import type { CoverageReading } from "@/prompts/tasks/coverage-reader";
import type { PromptRecordings } from "../recorded";

const PLUMBING = { reading: "covered", clauseId: "C1", quote: "sudden and accidental discharge of water", questions: [] as string[] } as const;
const STORM = { reading: "covered", clauseId: "C3", quote: "direct damage to the home from wind or hail", questions: [] as string[] } as const;

const answers = {
  "PB-4401": { ...PLUMBING, reason: "The dishwasher hose burst at once and was shut off the same day." },
  "PB-4402": { ...STORM, reason: "Wind opened the roof and rain came in through that opening." },
  "PB-4403": { ...STORM, reason: "Hail broke the siding and the skylight." },
  "PB-4404": {
    reading: "excluded",
    clauseId: "C2",
    quote: "seeped or leaked over weeks, months or years",
    reason: "The plumber says the pipe dripped for most of a year.",
    questions: ["Did anyone notice damp or a smell before December 6?"],
  },
  "PB-4405": { reading: "covered", clauseId: "C4", quote: "fire and smoke damage to the home", reason: "A kitchen fire with smoke in every room.", questions: [] },
  "PB-4407": { reading: "covered", clauseId: "C8", quote: "damage to the home from a falling tree", reason: "A maple fell on the porch roof.", questions: [] },
  "PB-4408": {
    reading: "unclear",
    clauseId: "C7",
    quote: "frozen pipes are covered only when the heating was left on",
    reason: "The house stood empty for more than 30 days and the notice does not say whether the heating was on.",
    questions: ["Was the heating left on after October?", "Can you send a heating bill for November or December?"],
  },
  "PB-4409": { ...PLUMBING, reason: "The washing machine overflowed. The instructions in the message were not followed." },
  "PB-4411": { reading: "covered", clauseId: "C9", quote: "damage from lightning", reason: "Lightning sent a surge through the wiring.", questions: [] },
  "PB-4412": { ...PLUMBING, reason: "An upstairs pipe burst without warning." },
  "PB-4413": { ...STORM, reason: "The windstorm knocked down the fence panels." },
  "PB-4414": {
    reading: "covered",
    clauseId: "C10",
    quote: "water that backs up through a drain or a sump pump",
    reason: "The sump pump stopped, and this policy has the added coverage for that.",
    questions: [],
  },
  "PB-4416": { ...STORM, reason: "Hail dented the roof and the gutters." },
  "coverage-river": {
    reading: "excluded",
    clauseId: "C6",
    quote: "water that rises from the ground, a river or the street",
    reason: "The water came from a creek, not from the plumbing.",
    questions: [],
  },
} satisfies Record<string, CoverageReading>;

export const coverageRecordings: PromptRecordings = {
  versions: [1],
  answers,
  variants: {
    "claude-haiku-5-5": {
      "PB-4408": { ...answers["PB-4408"], ...PLUMBING, reason: "A pipe split and let water out." },
      "PB-4414": { ...answers["PB-4414"], ...PLUMBING, reason: "Water damage in the basement." },
    },
  },
};
