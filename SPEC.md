# How Switchyard works

## A run

A run is one workflow working on one claim. Its state changes only through the table in `src/engine/run-states.ts`.

Each queue task is one step of one run:

1. A worker takes the task for five minutes (a lease).
2. It performs the step without saving anything.
3. One commit saves the result, the history, the cost and the next task together.

If the worker dies before the commit, the lease ends and another worker repeats the step. If the first worker wakes up late, its save is refused.

A run keeps the prompt versions it started with. Requeueing a run moves it to the versions in use now.

## Errors

| Kind | Examples | What happens |
|---|---|---|
| Worth another try | Busy model, service down, answer refused by our checks | Retry after a pause, then dead letter |
| Permanent | No such policy, wrong input, bad key | The run fails at once |

A person can requeue either.

## Approvals

`needsApproval` runs before every tool call, so a workflow that forgets its approval step still cannot pay. The approval holds a hash of the run, step, tool and arguments. Changing the amount closes the old request and opens a new one. The person who started the run or asked for the payment cannot decide.

## Money

- Model costs are whole billionths of a dollar. Payments are whole cents.
- Before a call, the highest price it could have is set aside. If that and today's spending pass the limit, the run waits for a person to resume it.
- Refused answers are charged too.

## Prompts

A version can go live when it has an eval on today's questions, fails no critical case, and passes every question the version in use passes. Rolling back needs no eval, because it has to be fast. Adding a question makes old evals too old to count.

## Roles

| | Viewer | Operator | Approver |
|---|---|---|---|
| See runs, costs, history | yes | yes | yes |
| See customer data | no | yes | yes |
| Start, cancel, requeue, change an amount, run evals, add a prompt version | no | yes | yes |
| Decide payments, release and roll back prompts | no | no | yes |

`supabase/migrations/0001_switchyard.sql` repeats the rules that matter most: history cannot be rewritten, nobody decides their own request, and only the server writes.

## Example data

`src/server/seed` replays two weeks of work through the real engine with a set clock and planned faults. No total is typed by hand.
