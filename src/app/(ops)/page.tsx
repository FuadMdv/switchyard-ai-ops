import { Dashboard } from "@/components/home/Dashboard";
import { StartRun } from "@/components/StartRun";
import { claimIdsOf, currentPerson, homeView, platform, workflowsView } from "@/server";
import { hasRole } from "@/server/access";
import "./home.css";

const dateFormat = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

/** Did the AI do its work, and what waits for me? */
export default async function HomePage() {
  const [person, opened] = await Promise.all([currentPerson(), platform()]);
  const [home, { workflows }, claimIds] = await Promise.all([homeView(opened, person), workflowsView(opened), claimIdsOf(opened)]);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Good morning, {person.name.split(" ")[0]}</h1>
          <p>{dateFormat.format(new Date(`${home.today}T12:00:00Z`))}. Claude reads insurance claims, people approve the payments.</p>
        </div>
        {hasRole(person, "operator") && <StartRun workflows={workflows} claimIds={claimIds} isMain={false} />}
      </header>
      <Dashboard home={home} />
    </div>
  );
}
