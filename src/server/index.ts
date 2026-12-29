/** Everything a page needs: `platform()` first, then a view with it. */
export { platform } from "./platform";
export { currentPerson, isDemo } from "./session";
export { people } from "./people";
export { overview } from "./views/overview";
export { homeView } from "./views/home";
export { runBoard } from "./views/run-board";
export { claimIdsOf, headlineOf, listRuns, runDetail } from "./views/runs";
export { approvalsView } from "./views/approvals";
export { queueView } from "./views/queue";
export { spendView } from "./views/spend";
export { comparisonView, promptDetail, promptsView } from "./views/prompts";
export { toolsView, workflowsView } from "./views/workflows";
