import { formatDay } from "@/lib/words";
import type { Answer } from "@/server/views/runs";
import { Bill } from "../Bill";

const MISSING_WORDS = { loss_date: "the day it happened", cause: "the cause", rooms: "the rooms", photos: "photos", item_list: "a list of the items" };
const READING_WORDS = { covered: "Covered", excluded: "Looks excluded", unclear: "Unclear" };

type FindingProps = { customerName: string | null; notice: string | null; found: Answer | null };

/** The source on the left, what Claude made of it on the right. The words it relied on are marked in the source. */
export function Finding({ customerName, notice, found }: FindingProps) {
  if (!notice) return null;
  if (!found) return <div className="finding"><Source title="The customer wrote" text={notice} /></div>;
  return (
    <div className="finding">
      {found.kind === "coverage" ? <div className="sources"><Source title="The customer wrote" text={notice} />{found.clause && <Source title={`Policy, clause ${found.clauseId}`} text={found.clause} quote={found.quote} />}</div>
        : found.kind === "letter" ? <div><h2>Confirmed facts</h2><ul className="source">{found.facts.map((fact) => <li key={fact}>{fact}</li>)}</ul></div>
        : <Source title="The customer wrote" text={notice} quote={found.kind === "notice" ? found.lossDateQuote : null} />}
      <div>
        <h2>{found.kind === "letter" ? "Claude wrote" : "Claude found"}</h2>
        <Answered found={found} customerName={customerName} />
      </div>
    </div>
  );
}

function Source({ title, text, quote }: { title: string; text: string; quote?: string | null }) {
  const [before, after] = quote ? [text.slice(0, text.indexOf(quote)), text.slice(text.indexOf(quote) + quote.length)] : [text, ""];
  return <div><h2>{title}</h2><blockquote className="source">{before}{quote && <mark>{quote}</mark>}{after}</blockquote></div>;
}

function Answered({ found, customerName }: { found: Answer; customerName: string | null }) {
  switch (found.kind) {
    case "estimate": return <><p className="answer">{found.summary}</p><Bill evidence={found} /></>;
    case "coverage": return <><p className="answer">{READING_WORDS[found.reading]}</p><p>{found.reason}</p>{found.questions.length > 0 && <ul className="questions">{found.questions.map((question) => <li key={question}>{question}</li>)}</ul>}</>;
    case "letter": return <><p className="answer">{found.subject}</p><p className="letter">{found.body.replace("{{customer}}", customerName ?? "customer")}</p></>;
    case "notice": return (
      <dl className="facts">
        <div><dt>Cause</dt><dd>{found.cause}</dd></div>
        <div><dt>Day</dt><dd>{found.lossDate ? formatDay(`${found.lossDate}T12:00:00Z`) : "Not given"}</dd></div>
        <div><dt>Where</dt><dd>{found.rooms.join(", ") || "Not given"}</dd></div>
        <div><dt>Emergency</dt><dd>{found.emergency ? "Yes" : "No"}</dd></div>
        {found.missing.length > 0 && <div><dt>Still missing</dt><dd>{found.missing.map((fact) => MISSING_WORDS[fact]).join(", ")}</dd></div>}
      </dl>
    );
  }
}
