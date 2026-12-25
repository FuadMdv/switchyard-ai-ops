import type { ReactNode } from "react";
import { formatDollars } from "@/lib/format";
import type { Payment } from "@/server/views/home";

type BillProps = { evidence: Pick<NonNullable<Payment["evidence"]>, "lines">; /** More rows under the lines. */ children?: ReactNode };

/** The estimate line by line. */
export function Bill({ evidence, children }: BillProps) {
  return (
    <table className="bill">
      <tbody>
        {evidence.lines.map(({ number, work, cents, held }) => (
          <tr key={number} data-held={held ? true : undefined}>
            <th scope="row">{work}{held && <small>{held.note}</small>}</th>
            <td>{formatDollars(cents)}</td>
          </tr>
        ))}
        {children}
      </tbody>
    </table>
  );
}
