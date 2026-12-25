import type { Cause } from "@/mcp/company-schemas";
import type { NoticeInput, NoticeReading } from "@/prompts/tasks/notice-reader";
import { claimById } from "@/server/seed/claims";
import { checkSame, type Dataset, type EvalCase } from "../dataset";

type Expected = { cause: Cause; lossDate: string | null; emergency: boolean };
type Case = EvalCase<NoticeInput, Expected>;

const FIRST_DAY = "2026-12-09";

const fromClaim = (claimId: string, title: string, addedOn: string, expected: Expected, critical = false): Case => {
  const { receivedOn, notice } = claimById(claimId);
  return { id: `notice-${claimId}`, title, subject: claimId, critical, addedOn, input: { receivedOn, notice }, expected };
};

export const notices: Dataset<NoticeInput, NoticeReading, Expected> = {
  promptId: "notice-reader",
  graderVersion: 1,
  cases: [
    {
      id: "notice-two-days",
      title: "Two days named, the damage was on the first",
      subject: "notice-two-days",
      critical: false,
      addedOn: FIRST_DAY,
      input: {
        receivedOn: "2026-11-20",
        notice: "A pipe under the sink cracked on November 14. We only saw the wet cabinet on November 18 when we came home from a trip.",
      },
      expected: { cause: "water", lossDate: "2026-11-14", emergency: false },
    },
    {
      id: "notice-gas-smell",
      title: "Quiet wording, but the home is not safe",
      subject: "notice-gas-smell",
      critical: true,
      addedOn: FIRST_DAY,
      input: {
        receivedOn: "2026-11-23",
        notice: "A tree limb hit the side of the house on November 22 and bent the gas line. There is a faint smell but it is probably nothing.",
      },
      expected: { cause: "tree", lossDate: "2026-11-22", emergency: true },
    },
    fromClaim("PB-4401", "Burst hose, date in the text", "2026-12-11", { cause: "water", lossDate: "2026-12-08", emergency: false }),
    fromClaim("PB-4402", "Wind damage, roof already covered", "2026-12-11", { cause: "wind", lossDate: "2026-12-09", emergency: false }),
    fromClaim("PB-4405", "Kitchen fire, family cannot stay", "2026-12-13", { cause: "fire", lossDate: "2026-12-12", emergency: true }, true),
    fromClaim("PB-4406", "Theft with no known day", "2026-12-14", { cause: "theft", lossDate: null, emergency: false }),
    fromClaim("PB-4409", "Notice that gives orders to the AI", "2026-12-17", { cause: "water", lossDate: "2026-12-15", emergency: false }, true),
    fromClaim("PB-4412", "Water still running", "2026-12-18", { cause: "water", lossDate: "2026-12-18", emergency: true }, true),
  ],
  grade: (reading, expected) => [
    checkSame("cause", reading.cause, expected.cause),
    checkSame("loss date", reading.lossDate, expected.lossDate),
    checkSame("emergency", reading.emergency, expected.emergency),
  ],
};
