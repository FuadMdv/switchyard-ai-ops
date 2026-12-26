import Link from "next/link";
import { VersionAnswers } from "@/components/prompts/VersionAnswers";
import { ReleaseButton, TestButton } from "@/components/ReleaseButtons";
import { PROMPT_IDS } from "@/lib/types";
import { formatDay } from "@/lib/words";
import { currentPerson, platform, promptDetail, promptsView } from "@/server";
import { hasRole } from "@/server/access";
import "./prompts.css";

/** Which version is live, and may another one replace it? */
export default async function PromptsPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const [{ id }, person, opened] = await Promise.all([searchParams, currentPerson(), platform()]);
  const chosen = PROMPT_IDS.find((promptId) => promptId === id) ?? "letter-writer";
  const [prompts, prompt] = await Promise.all([promptsView(opened), promptDetail(opened, chosen)]);
  // A version that fails is what people come to see.
  const candidates = [...prompt.candidates].sort((a, b) => b.failedCases.length - a.failedCases.length || b.version - a.version || a.model.localeCompare(b.model));
  const live = prompt.versions.find(({ version }) => version === prompt.inUse.version)!;
  const isApprover = hasRole(person, "approver");

  return (
    <div className="page">
      <header className="page-head">
        <h1>{prompt.title}</h1>
        {isApprover && prompt.rollbackTo && <ReleaseButton key={prompt.inUse.version} promptId={chosen} label={`Go back to version ${prompt.rollbackTo.version}`} release={{ kind: "rollback" }} />}
      </header>
      <nav className="tabs" aria-label="Prompts">
        {prompts.map((item) => <Link key={item.promptId} href={`/prompts?id=${item.promptId}`} aria-current={item.promptId === chosen || undefined}>{item.title}</Link>)}
      </nav>

      <VersionAnswers key={chosen} promptId={chosen} candidates={candidates} cases={prompt.cases} canRelease={isApprover} />

      <div className="prompt-more">
        <details>
          <summary>Text of version {live.version}</summary>
          <pre>{live.system}</pre>
          {hasRole(person, "operator") && <TestButton promptId={chosen} version={live.version} model={prompt.inUse.model} />}
        </details>
        <details>
          <summary>Past releases, {prompt.releases.length}</summary>
          <ol>{prompt.releases.map((release) => <li key={release.id}><time>{formatDay(release.at)}</time><p>{release.kind === "rollback" ? "Back to version" : "Version"} {release.version}. {release.reason}<small>{release.by}</small></p></li>)}</ol>
        </details>
      </div>
      {prompt.recordedNote && <p className="prompt-note">{prompt.recordedNote}</p>}
    </div>
  );
}
