# Switchyard

An internal platform where a company runs and controls its AI agents. The example company, Pellbrook Mutual, handles home-insurance claims. It is invented, and so are its people, claims and policies.

An agent here is a workflow with fixed steps: ask a model, use a tool, choose a branch, wait for a person. The model reads and writes. Code decides what happens next and when money moves.

![Home: payments to approve, runs that stopped, and the estimate behind one payment](docs/home.png)

## What works

- **Workflows that survive a crash.** Every step is saved with its result. A new worker continues where the last one stopped.
- **Tools over MCP.** The engine finds the tools through an MCP client. Each workflow has its own list of allowed tools, and wrong input never leaves.
- **A queue.** Leases, retries with growing random pauses, a limit on attempts, and a place for runs that need a person.
- **One payment, even after a retry.** The company's system knows each payment by a key made from the run and the step.
- **Approvals.** Payments over $5,000 wait for an approver who did not ask for them. The approval belongs to one exact amount and expires after 24 hours.
- **Budgets.** Each workflow has a daily limit. A run stops before a model call that could go over it.
- **Prompt versions and evals.** A version never changes. It goes live only if it passes today's questions at least as well as the one in use.
- **History.** Every step, call, retry and decision, with customer data and secrets removed.

## Screens

| Screen | The question it answers |
|---|---|
| Home `/` | Did the AI do its work, and what waits for me? The open runs in three columns (payments to approve, runs that stopped, runs Claude works on), a dash for every step, and the payment to approve with the estimate behind it. |
| All runs `/runs` | How much did the AI do alone? A click on a day or the menu narrows the list. |
| One run `/runs/RUN-1043` | What did Claude read, what did it find, and what is left for a person? The steps stand on a rail, and each opens with what went in and what came back. |
| Queue `/queue` | What runs next, what gave up, and what happened on every failed try? |
| Processes `/processes` | Who does each step, how many runs went through it, and which ones stand there now? |
| Prompts `/prompts` | May another version go live? Every version answers the same questions. One of them stands beside the live one with the wrong words marked. |
| Tools `/tools` | What can the AI touch, what did the latest call send and get back, and how often did it fail? |
| Spend `/spend` | Where does the model money go, day by day, by process or by model? |

## Run it

```
npm install
npm run dev
npm test
npm run eval
npx tsc --noEmit
npm run lint
```

No key is needed. Without one, model answers come from recorded files. To use Claude, set `ANTHROPIC_API_KEY`; `npm run eval -- --live` runs the evals against it and costs money.

## The public demo

On a host with several servers the demo needs one Postgres database, or each server would show its own data.

1. Run `supabase/migrations/0002_public_demo.sql` in the database. The demo needs no other table.
2. Set `DATABASE_URL` on the host, and `ANTHROPIC_API_KEY` for live answers.

The whole state is one row (`src/lib/shared-state.ts`), and it starts over every day at 8:00 UTC and with every release. One change is
saved at a time. That is enough for a demo. A real customer gets the tables from the other migration files.

All visitors together get `AI_CALLS_PER_DAY` calls to Claude, 40 by default (`src/lib/claude-limit.ts`). After that the app works as it
does without a key.

## What to know before you trust it

- **Recorded answers were written by hand.** They were not captured from a model. Their token counts and response times are estimates. They test our code. Pass rates, costs and model comparisons in the example say nothing about how well a model does.
- **Live Claude has never been called from this project.** The client is tested with the real SDK and a pretend network.
- **The app keeps its data in memory,** or in one row for the public demo. The full Postgres store passes the same engine tests, but only in PGlite, and the app is not wired to it.
- **Sign-in is a stand-in.** A cookie names one of the example people, and anyone can change it. Roles are checked on the server, but real use needs real sign-in.
- **There is no worker process.** Work is done when someone acts, or when `POST /api/queue/tick` is called.
- **The company's records and payments are pretend.** The one-payment promise depends on the other system honoring the key.
- **Budgets cover runs, not evals.** Prices were read from the [official page](https://platform.claude.com/docs/en/about-claude/pricing) on December 23, 2026. That page gives no start date, so the list is applied from December 1.
- **The date is fixed** at December 23, 2026, and the clock stops at the end of that day.

More detail is in [SPEC.md](SPEC.md). Why it is built this way: [docs/DECISIONS.md](docs/DECISIONS.md).
