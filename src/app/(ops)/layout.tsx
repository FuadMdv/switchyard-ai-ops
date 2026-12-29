import { Shell } from "@/components/Shell";
import { currentPerson, isDemo, overview, people, platform } from "@/server";

// The data changes with every action, so nothing here is built ahead of time.
export const dynamic = "force-dynamic";

export default async function OpsLayout({ children }: { children: React.ReactNode }) {
  const [person, { needsYou }] = await Promise.all([currentPerson(), platform().then(overview)]);
  return <Shell waiting={needsYou.length} person={person} people={isDemo() ? people : null}>{children}</Shell>;
}
