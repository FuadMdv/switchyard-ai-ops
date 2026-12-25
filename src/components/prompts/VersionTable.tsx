"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { capitalize, formatCost, modelName } from "@/lib/words";
import type { PromptDetail } from "@/server/views/prompts";
import { ReleaseButton } from "../ReleaseButtons";

type VersionTableProps = Pick<PromptDetail, "promptId" | "candidates" | "cases"> & { canRelease: boolean };
type Candidate = PromptDetail["candidates"][number];

/** Every tested version against the same questions. A failed answer opens and says what was wrong. */
export function VersionTable({ promptId, candidates, cases, canRelease }: VersionTableProps) {
  const firstFailed = candidates.find(({ failedCases }) => failedCases.length > 0);
  const [open, setOpen] = useState(firstFailed ? { candidateId: firstFailed.id, caseId: firstFailed.failedCases[0] } : null);
  const openCandidate = candidates.find(({ id }) => id === open?.candidateId);
  const openCase = cases.find(({ id }) => id === open?.caseId);

  return (
    <section className="card versions">
      <div className="versions-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Question</th>
              {candidates.map((candidate) => <th key={candidate.id} scope="col"><b>Version {candidate.version}</b><small>{modelName(candidate.model)}, {formatCost(candidate.costDollars)} a test</small></th>)}
            </tr>
          </thead>
          <tbody>
            {cases.map(({ id, title }) => (
              <tr key={id}>
                <th scope="row">{title}</th>
                {candidates.map((candidate) => (
                  <td key={candidate.id}>
                    {candidate.failedCases.includes(id)
                      ? <button aria-pressed={openCandidate === candidate && open?.caseId === id} onClick={() => setOpen({ candidateId: candidate.id, caseId: id })}>Fails</button>
                      : <Check aria-label="Passes" />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td />{candidates.map((candidate) => <td key={candidate.id}><Verdict promptId={promptId} candidate={candidate} canRelease={canRelease} /></td>)}</tr>
          </tfoot>
        </table>
      </div>
      {openCandidate && openCase && (
        <div className="failure" aria-live="polite">
          <h2>Version {openCandidate.version} on {modelName(openCandidate.model)}: {openCase.title.toLowerCase()}</h2>
          {openCandidate.answers.find(({ caseId }) => caseId === openCase.id)?.checks.filter(({ passed }) => !passed).map(({ name, detail }) => <p key={name}>{problemIn(name, detail)}</p>)}
        </div>
      )}
    </section>
  );
}

/** "Expected true, got false" says nothing without the name of the field. */
const problemIn = (name: string, detail: string | null) => capitalize(detail?.startsWith("Expected") ? `${name}: ${detail.charAt(0).toLowerCase()}${detail.slice(1)}` : (detail ?? name));

function Verdict({ promptId, candidate, canRelease }: { promptId: PromptDetail["promptId"]; candidate: Candidate; canRelease: boolean }) {
  if (candidate.isInUse) return <b className="accent">Live now</b>;
  if (candidate.blockers.length > 0) return <span className="quiet">Cannot go live</span>;
  if (!canRelease) return <span>May go live</span>;
  return <ReleaseButton promptId={promptId} label="Make it live" release={{ kind: "promote", version: candidate.version, model: candidate.model }} />;
}
