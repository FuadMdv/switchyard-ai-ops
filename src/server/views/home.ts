import type { Person } from "@/lib/types";
import { hasRole } from "../access";
import type { Platform } from "../platform";
import { approvalsView } from "./approvals";
import { runBoard, type BoardRun } from "./run-board";

/** The runs by day, what waits for a person, and how earlier payments were decided. */
export async function homeView(opened: Platform, person: Person) {
  const [board, { pending, pendingCents, closed }] = await Promise.all([runBoard(opened, person), approvalsView(opened, person)]);
  const isPayment = ({ status }: BoardRun) => status === "waiting_approval";
  const longestFirst = (a: BoardRun, b: BoardRun) => a.updatedAt.localeCompare(b.updatedAt);
  const stopped = board.runs.filter(({ waits }) => waits);
  return {
    ...board,
    /** Photos of a home are hidden together with the names. */
    showsPhotos: hasRole(person, "operator"),
    /** The one that runs out first on top. */
    payments: pending,
    paymentsCents: pendingCents,
    /** The payments in the same order, then the runs that stopped for another reason. */
    waiting: [...pending.map(({ runId }) => stopped.find(({ id }) => id === runId)!), ...stopped.filter((run) => !isPayment(run)).sort(longestFirst)],
    /** Newest first. Expired and replaced requests were never decided. */
    decisions: closed
      .filter(({ status }) => status === "approved" || status === "rejected")
      .map(({ id, runId, claimId, amountCents, status, decidedBy, decidedAt, note }) => ({ id, runId, claimId, amountCents, status, decidedBy: decidedBy!, decidedAt: decidedAt!, note }))
      .sort((a, b) => b.decidedAt.localeCompare(a.decidedAt)),
  };
}
export type Home = Awaited<ReturnType<typeof homeView>>;
export type Payment = Home["payments"][number];
