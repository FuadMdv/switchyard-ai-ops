"use client";

import { Check, X } from "lucide-react";
import { useState } from "react";
import type { Check as Checked } from "@/lib/types";
import { capitalize, formatCost, modelName } from "@/lib/words";
import type { PromptDetail } from "@/server/views/prompts";
import { ReleaseButton } from "../ReleaseButtons";

type VersionAnswersProps = Pick<PromptDetail, "promptId" | "candidates" | "cases"> & { canRelease: boolean };
type Candidate = PromptDetail["candidates"][number];

/** One test question at a time: what another version answered to it, beside the version that is live. */
export function VersionAnswers({ promptId, candidates, cases, canRelease }: VersionAnswersProps) {
  const failsOn = (caseId: string) => candidates.filter(({ failedCases }) => failedCases.includes(caseId)).length;
  const [caseId, setCaseId] = useState((cases.find(({ id }) => failsOn(id) > 0) ?? cases[0]).id);
  const live = candidates.find(({ isInUse }) => isInUse);
  const others = candidates.filter((candidate) => candidate !== live);
  const [otherId, setOtherId] = useState(others[0]?.id);
  const shown = [others.find(({ id }) => id === otherId), live].filter((candidate) => candidate !== undefined);

  return (
    <div className="answers">
      <section className="card rows questions-list">
        <header><h2>Test questions <span>{cases.length}</span></h2></header>
        <ul>
        {cases.map(({ id, title }) => (
          <li key={id}>
            <button aria-pressed={id === caseId} onClick={() => setCaseId(id)}>
              <i>{failsOn(id) ? <X className="fails" /> : <Check />}</i>
              <span>{title}<small>{failsOn(id) ? `${failsOn(id)} of ${candidates.length} fail` : "All pass"}</small></span>
            </button>
          </li>
        ))}
        </ul>
      </section>
      <div>
        {others.length > 1 && (
          <div className="tabs" role="group" aria-label="Version to compare with the live one">
            {others.map(({ id, version, model }) => <button key={id} aria-pressed={id === otherId} onClick={() => setOtherId(id)}>Version {version}, {modelName(model)}</button>)}
          </div>
        )}
        <ul className="answers-grid" aria-live="polite">
          {shown.map((candidate) => (
            <li key={candidate.id} className="card" data-live={candidate.isInUse || undefined}>
              <header>
                <h2>Version {candidate.version}<small>{modelName(candidate.model)}, {formatCost(candidate.costDollars)} a test</small></h2>
                <Verdict promptId={promptId} candidate={candidate} canRelease={canRelease} />
              </header>
              <Answer answer={candidate.answers.find((answer) => answer.caseId === caseId)} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Answer({ answer }: { answer?: Candidate["answers"][number] }) {
  if (!answer) return <p className="quiet">Not asked yet.</p>;
  const failed = answer.checks.filter(({ passed }) => !passed);
  return (
    <>
      {answer.words && (
        <article className="answer-text">
          <h3>{answer.words.title}</h3>
          <p><Marked text={answer.words.text} words={failed.flatMap(wordsToBlame)} /></p>
        </article>
      )}
      <footer>
        {failed.length === 0 ? <p><Check /> Passes</p> : failed.map(({ name, detail }) => <p key={name} className="fails"><X /> {problemIn(name, detail)}</p>)}
      </footer>
    </>
  );
}

/** The words a check complains about, such as a promise in a letter. */
function wordsToBlame({ detail }: Checked): string[] {
  const quoted = [...(detail ?? "").matchAll(/"([^"]+)"/g)].map(([, words]) => words);
  const unwanted = detail?.startsWith("Should not say: ") ? detail.replace("Should not say: ", "").split(", ") : [];
  return [...quoted, ...unwanted];
}

function Marked({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return text;
  const escaped = words.map((each) => each.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  // Splitting by a group keeps the found words at every second place.
  return text.split(new RegExp(`(${escaped.join("|")})`, "gi")).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}

/** "Expected true, got false" says nothing without the name of the field. */
const problemIn = (name: string, detail: string | null) => capitalize(detail?.startsWith("Expected") ? `${name}: ${detail.charAt(0).toLowerCase()}${detail.slice(1)}` : (detail ?? name));

function Verdict({ promptId, candidate, canRelease }: { promptId: PromptDetail["promptId"]; candidate: Candidate; canRelease: boolean }) {
  if (candidate.isInUse) return <b className="accent">Live now</b>;
  if (candidate.blockers.length > 0) return <span className="quiet">Cannot go live</span>;
  if (!canRelease) return <span>May go live</span>;
  return <ReleaseButton promptId={promptId} label="Make it live" release={{ kind: "promote", version: candidate.version, model: candidate.model }} />;
}
