import { CircleCheckBig, Hourglass, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { formatDollars } from "@/lib/format";
import type { Home } from "@/server/views/home";

/** Who waits, how much money stands still, and how often the AI needed nobody. */
export function Figures({ home: { waiting, paymentsCents, payments, totals } }: { home: Home }) {
  return (
    <ul className="figures">
      <Figure icon={<Hourglass />} name="Wait for a person" value={waiting.length} note={`${payments.length} to approve`} />
      <Figure icon={<Wallet />} name="Money on hold" value={formatDollars(paymentsCents)} note={`in ${payments.length} claims`} />
      <Figure icon={<CircleCheckBig />} name="Finished alone" value={`${Math.round((totals.alone / Math.max(1, totals.runs)) * 100)}%`} note={`${totals.alone} of ${totals.runs}`} />
    </ul>
  );
}

const Figure = ({ icon, name, value, note }: { icon: ReactNode; name: string; value: ReactNode; note: string }) => (
  <li className="card"><p>{icon}{name}</p><strong>{value}</strong><small>{note}</small></li>
);
