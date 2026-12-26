import type { CoverageReading } from "@/prompts/tasks/coverage-reader";
import type { EstimateReading } from "@/prompts/tasks/estimate-reviewer";
import type { Letter } from "@/prompts/tasks/letter-writer";
import type { NoticeReading } from "@/prompts/tasks/notice-reader";
import type { PromptId } from "@/lib/types";
import { capitalize, formatDay } from "@/lib/words";

export type AnswerWords = { title: string; text: string };

const READINGS = { covered: "Covered", excluded: "Looks excluded", unclear: "Unclear" };

/** An answer as a person would read it. The model returns data, and every prompt has its own shape. */
export function answerWords(promptId: PromptId, output: unknown): AnswerWords {
  switch (promptId) {
    case "letter-writer": {
      const { subject, body } = output as Letter;
      return { title: subject, text: body.replace("{{customer}}", "customer") };
    }
    case "coverage-reader": {
      const { reading, clauseId, reason, questions } = output as CoverageReading;
      return { title: clauseId ? `${READINGS[reading]}, clause ${clauseId}` : READINGS[reading], text: [reason, ...questions].join("\n\n") };
    }
    case "estimate-reviewer": {
      const { held, summary } = output as EstimateReading;
      return { title: held.length ? `Holds back ${held.length === 1 ? "line" : "lines"} ${held.map(({ line }) => line).join(", ")}` : "Holds nothing back", text: [summary, ...held.map(({ note }) => note)].join("\n\n") };
    }
    case "notice-reader": {
      const { cause, lossDate, rooms, emergency, summary } = output as NoticeReading;
      const facts = [lossDate ? formatDay(`${lossDate}T12:00:00Z`) : "No day given", rooms.join(", ") || "No room given", ...(emergency ? ["Emergency"] : [])];
      return { title: capitalize(cause.replaceAll("_", " ")), text: [facts.join(". ") + ".", summary].join("\n\n") };
    }
  }
}
