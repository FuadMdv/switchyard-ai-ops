# Working on Switchyard

Read `SPEC.md` first.

- `src/engine` holds the rules and knows nothing about Next. `src/server` holds roles, requests and views. Routes stay a few lines long.
- Pages read through `src/server/index.ts` and never touch the store.
- Everything a run saves goes through `store.commit`, in one piece.
- Log with `logEvent`. It removes customer data.
- Take time and chance from `deps.clock` and `deps.random`.
- Never edit a prompt version. Add a new one, and record or run its answers.
- Do not type totals. Compute them in a view.
- Viewers must not receive customer data, not even in JSON.
- A change to a store rule needs both `memory-store.ts` and `sql-store.ts`. `tests/engine.test.ts` runs on both.
- Every page calls `currentPerson()`, also when it does not need the name: a layout does not protect the pages under it.
- `src/server/company.ts` runs the engine on the company's tables, `src/server/platform.ts` the demo. The code between them is shared.
- All people, companies and claims are invented. No real-looking phone numbers.

Before you finish: `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run eval`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
