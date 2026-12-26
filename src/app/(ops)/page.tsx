import { Dashboard } from "@/components/home/Dashboard";
import { StartRun } from "@/components/StartRun";
import { claimIdsOf, currentPerson, homeView, platform, workflowsView } from "@/server";
import { hasRole } from "@/server/access";
import { capitalize, countWord } from "@/lib/words";
import "./home.css";

const dateFormat = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

/** Did the AI do its work, and what waits for me? */
export default async function HomePage() {
  const [person, opened] = await Promise.all([currentPerson(), platform()]);
  const [home, { workflows }, claimIds] = await Promise.all([homeView(opened, person), workflowsView(opened), claimIdsOf(opened)]);
  const waiting = home.waiting.length;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{waiting === 0 ? "No run waits for a person" : waiting === 1 ? "One run waits for a person" : `${capitalize(countWord(waiting))} runs wait for a person`}</h1>
          <p>{dateFormat.format(new Date(`${home.today}T12:00:00Z`))}. Claude finished {home.totals.alone} of {home.totals.runs} insurance runs alone.</p>
        </div>
        {hasRole(person, "operator") && <StartRun workflows={workflows} claimIds={claimIds} isMain={false} />}
      </header>
      <Dashboard home={home} />
    </div>
  );
}
