# Switchyard

[![Checks](https://github.com/FuadMdv/switchyard-ai-ops/actions/workflows/checks.yml/badge.svg)](https://github.com/FuadMdv/switchyard-ai-ops/actions/workflows/checks.yml)

An internal platform where a company runs and controls its AI agents. The example company, Pellbrook Mutual, handles home-insurance claims. It is invented, and so are its people, claims and policies.

An agent here is a workflow with fixed steps: ask a model, use a tool, choose a branch, wait for a person. The model reads and writes. Code decides what happens next and when money moves.

![Home: three figures, runs by day, the open runs, and the estimate behind one payment](docs/home.png)

## What works

- **Workflows that survive a crash.** Every step is saved with its result. A new worker continues where the last one stopped.
- **Tools over MCP.** The engine finds the tools through an MCP client. Each workflow has its own list of allowed tools, and wrong input never leaves.
- **A queue.** Leases, retries with growing random pauses, a limit on attempts, and a place for runs that need a person.
- **One payment, even after a retry.** The company's system knows each payment by a key made from the run and the step.
- **Approvals.** Payments over $5,000 wait for an approver who did not ask for them. The approval belongs to one exact amount and expires after 24 hours.
- **Approvals in Slack.** A payment that waits appears in a channel with Approve and Reject. A press goes through the same rules as the screen.
- **Budgets.** Each workflow has a daily limit. A run stops before a model call that could go over it.
- **Prompt versions and evals.** A version never changes. It goes live only if it passes today's questions at least as well as the one in use.
- **History.** Every step, call, retry and decision, with customer data and secrets removed.

## Screens

| Screen | The question it answers |
|---|---|
| Home `/` | Did the AI do its work, and what waits for me? Three figures, the runs by day, the open runs with a dash for every step, and the payment to approve with the estimate behind it. A click on a day lists its runs. |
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

No key is needed. Without one, model answers come from recorded files. To use Claude, set `ANTHROPIC_API_KEY`; `npm run eval -- --live` runs the evals against it, costs money, and writes accuracy, time and cost to `evals/RESULTS.md`.

## For a company: its own tables and accounts

The demo needs no sign-in, and a visitor can look at it as any of the example people. With `COMPANY_DATABASE_URL` set, the
switch between people is gone: everybody signs in with an email and a password, and everything is kept in the tables of
`supabase/migrations`. Any Postgres works; on a plain one the setup adds the few parts of Supabase the tables expect.

```
export COMPANY_DATABASE_URL=postgres://...
npm run db:setup -- --example     # tables, example people and their history, moved to end today
npm run account -- graham graham@pellbrook.example
npm run build && npm start
npm run worker                    # in another terminal; start as many as you like
```

- Passwords are saved as scrypt hashes, session tokens as SHA-256 hashes. A session lasts 12 hours, and a new password ends all of them.
- After five wrong passwords the account waits 15 minutes. Whoever knows an email can cause that wait on purpose.
- There is no screen for accounts and no "forgot password": both go through `npm run account`.
- `tests/company.test.ts` runs in memory with PGlite, and in GitHub Actions on a Postgres 17 server with an ordinary user.

### Approvals in Slack

The worker posts every payment that waits into one channel and writes the result into the message once somebody has decided, in
Slack or on the screen.

1. Create a Slack app from `slack-app.json`, with your address in `request_url`, and install it. It asks for one right: `chat:write`.
2. Set `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`, `SLACK_CHANNEL` and `APP_URL` for the app and the worker, and invite the app to the channel.
3. Say who is who: `npm run slack:link -- graham U012ABCDEF`.

- Every press carries the fingerprint of the exact payment. If the amount changed since, the press is refused and the person is told why.
- Only people linked by an administrator can decide. A Slack name or email proves nothing here.
- The endpoint takes only requests with Slack's signature that are less than five minutes old.
- The message holds the amount, the claim number and the reason. The customer's name and the claim text stay out of the channel.
- If a worker dies between sending and saving, the message can appear twice. The payment still goes out once.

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
- **The Slack part is tested with a pretend Slack,** and with the signature example from Slack's own documentation. It has not run in a real workspace yet.
- **The public demo keeps its data in one row,** or in memory. The company's tables are for a real installation; no company runs on them yet.
- **The demo has no worker process.** There, work is done when someone acts, or when `POST /api/queue/tick` is called. On the company's tables, `npm run worker` does it.
- **The company's records and payments are pretend.** The one-payment promise depends on the other system honoring the key.
- **Budgets cover runs, not evals.** Prices were read from the [official page](https://platform.claude.com/docs/en/about-claude/pricing) on December 23, 2026. That page gives no start date, so the list is applied from December 1.
- **The date of the demo is fixed** at December 23, 2026, and its clock stops at the end of that day. On the company's tables the time is real.

More detail is in [SPEC.md](SPEC.md). Why it is built this way: [docs/DECISIONS.md](docs/DECISIONS.md).
