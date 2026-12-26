import { CircleCheck, Hand, HandCoins, ScanText } from "lucide-react";
import type { ReactNode } from "react";
import { formatDollars } from "@/lib/format";
import type { Home } from "@/server/views/home";

const SHARES = [
  { how: "alone", label: "Finished alone" },
  { how: "person", label: "Needed a person" },
  { how: "moving", label: "Claude is working" },
] as const;

/** How much of the work Claude did alone: one line that holds every run, and the four figures behind it. */
export function RunShare({ totals, waiting, payments, paymentsCents }: Pick<Home, "totals" | "waiting" | "payments" | "paymentsCents">) {
  return (
    <section className="card share" aria-label="Runs since December 10">
      <header>
        <h2>{totals.runs} runs since December 10</h2>
        <ul>{SHARES.map(({ how, label }) => <li key={how}><i data-how={how} />{label}</li>)}</ul>
      </header>
      <div className="share-line">{SHARES.map(({ how }) => totals[how] > 0 && <i key={how} data-how={how} style={{ flexGrow: totals[how] }} />)}</div>
      <dl>
        <Figure icon={<CircleCheck />} label="Finished alone" value={`${Math.round((totals.alone / totals.runs) * 100)}%`} detail={`${totals.alone} runs`} />
        <Figure icon={<ScanText />} label="Working now" value={totals.moving} detail={totals.moving === 1 ? "run" : "runs"} />
        <Figure icon={<Hand />} label="Waiting" value={waiting.length} detail="for a person" />
        <Figure icon={<HandCoins />} label="To approve" value={formatDollars(paymentsCents)} detail={payments.length === 1 ? "1 payment" : `${payments.length} payments`} />
      </dl>
    </section>
  );
}

type FigureProps = { icon: ReactNode; label: string; value: ReactNode; detail: string };

function Figure({ icon, label, value, detail }: FigureProps) {
  return <div><dt>{icon} {label}</dt><dd><b>{value}</b> {detail}</dd></div>;
}
