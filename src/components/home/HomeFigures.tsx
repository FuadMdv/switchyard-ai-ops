import { CircleCheckBig, Hourglass, Wallet } from "lucide-react";
import { formatDollars } from "@/lib/format";
import type { Home } from "@/server/views/home";
import { Figure, Figures, percentOf } from "../Figures";

/** Who waits, how much money stands still, and how often the AI needed nobody. */
export function HomeFigures({ home: { waiting, paymentsCents, payments, totals } }: { home: Home }) {
  return (
    <Figures>
      <Figure icon={<Hourglass />} name="Wait for a person" value={waiting.length} note={`${payments.length} to approve`} />
      <Figure icon={<Wallet />} name="Money on hold" value={formatDollars(paymentsCents)} note={`in ${payments.length} claims`} />
      <Figure icon={<CircleCheckBig />} name="Finished alone" value={percentOf(totals.alone, totals.runs)} note={`${totals.alone} of ${totals.runs}`} />
    </Figures>
  );
}
