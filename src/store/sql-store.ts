import { StaleWriteError } from "@/engine/errors";
import { OFFICE_TIME_ZONE } from "@/lib/clock";
import type { Approval, EvalRun, ModelCall, PromptId, PromptVersion, Release, Run, RunEvent, Task } from "@/lib/types";
import { fromRow, insert, type Queries, type Sql } from "./sql-rows";
import type { Change, Store } from "./store";

type Row = Record<string, unknown>;

const UNIQUE_VIOLATION = "23505";
const isDuplicate = (error: unknown) => (error as { code?: string }).code === UNIQUE_VIOLATION;

const RUNS = `select runs.*, run_states.state from runs join run_states on run_states.run_id = runs.id`;

/** The same rules as `memoryStore`, in Postgres. Runs against the tables in supabase/migrations. */
export function sqlStore(sql: Sql): Store {
  const list = async <T>(text: string, values: unknown[] = []) => (await sql.query<Row>(text, values)).rows.map((row) => fromRow<T>(row));

  /** `position` keeps the order of additions and is not part of our types. */
  async function added<T>(table: string, order: string, promptId?: PromptId) {
    const where = promptId ? "where prompt_id = $1" : "";
    const rows = await list<T & { position?: unknown }>(`select * from ${table} ${where} order by ${order}`, promptId ? [promptId] : []);
    return rows.map((row) => {
      delete row.position;
      return row as T;
    });
  }

  return {
    async commit(change) {
      const saved = { ...change.run, revision: change.run.revision + 1, updatedAt: change.at };
      await sql.transaction(async (tx) => {
        await saveRun(tx, saved, change.run.revision);
        await finishTask(tx, change);
        await closeApproval(tx, change);
        await addRecords(tx, change);
      });
      return saved;
    },

    async claimTask(worker, now, leaseUntil) {
      // `skip locked` lets many workers ask at once without waiting for each other or getting the same task.
      const [claimed] = await list<Task & { takenOver: boolean }>(
        `with due as (
           select id, status from tasks
           where (status = 'queued' and run_after <= $2) or (status = 'leased' and lease_until <= $2)
           order by run_after, id limit 1 for update skip locked
         )
         update tasks set status = 'leased', lease_owner = $1, lease_until = $3, attempt = attempt + 1
         from due where tasks.id = due.id
         returning tasks.*, due.status = 'leased' as taken_over`,
        [worker, now, leaseUntil],
      );
      if (!claimed) return null;
      const { takenOver, ...task } = claimed;
      return { task, takenOver };
    },

    async dropTask(taskId, at) {
      await sql.query(`update tasks set status = 'dropped', finished_at = $2, lease_owner = null, lease_until = null where id = $1`, [taskId, at]);
      await sql.query(`delete from spend_reservations where task_id = $1`, [taskId]);
    },

    async reserveSpend({ taskId, workflowId, day, amountNanos, limitNanos, now, expiresAt }) {
      const reserved = await sql.transaction(async (tx) => {
        // One budget is checked by one worker at a time. Without this, two could both see room for the last call.
        await tx.query(`select pg_advisory_xact_lock(hashtext($1))`, [`${workflowId}/${day}`]);
        const { rows } = await tx.query<{ used: string | number }>(
          `select
             coalesce((select sum(cost_nanos) from model_calls where workflow_id = $1 and (at at time zone '${OFFICE_TIME_ZONE}')::date = $2::date), 0)
             + coalesce((select sum(amount_nanos) from spend_reservations where workflow_id = $1 and day = $2::date and expires_at > $3 and task_id <> $4), 0)
             as used`,
          [workflowId, day, now, taskId],
        );
        if (Number(rows[0].used) + amountNanos > limitNanos) return false;
        await tx.query(
          `insert into spend_reservations (task_id, workflow_id, day, amount_nanos, expires_at) values ($1, $2, $3, $4, $5)
           on conflict (task_id) do update set day = excluded.day, amount_nanos = excluded.amount_nanos, expires_at = excluded.expires_at`,
          [taskId, workflowId, day, amountNanos, expiresAt],
        );
        return true;
      });
      return reserved === true;
    },

    run: async (id) => (await list<Run>(`${RUNS} where runs.id = $1`, [id]))[0] ?? null,
    runs: () => list<Run>(`${RUNS} order by created_at, runs.id`),
    events: (runId) =>
      runId
        ? list<RunEvent>(`select * from run_events where run_id = $1 order by sequence`, [runId])
        : list<RunEvent>(`select * from run_events order by at, run_id, sequence`),
    tasks: () => list<Task>(`select * from tasks order by created_at, id`),
    modelCalls: async () => (await list<ModelCall>(`select * from model_calls order by at, id`)).map((call) => ({ ...call, costNanos: Number(call.costNanos) })),
    approvals: () => list<Approval>(`select * from approvals order by requested_at, id`),

    promptVersions: (promptId) => added<PromptVersion>("prompt_versions", "prompt_id, version", promptId),
    async addPromptVersion(version) {
      try {
        await insert(sql, "prompt_versions", version);
      } catch (error) {
        throw isDuplicate(error) ? new StaleWriteError(`Version ${version.version} already exists`) : error;
      }
    },
    releases: (promptId) => added<Release>("releases", "position", promptId),
    addRelease: async (release) => void (await insert(sql, "releases", release)),
    evalRuns: (promptId) => added<EvalRun>("eval_runs", "position", promptId),
    addEvalRun: async (run) => void (await insert(sql, "eval_runs", run)),
  };
}

async function saveRun(tx: Queries, { state, ...run }: Run, readRevision: number) {
  if (readRevision === 0) {
    try {
      await insert(tx, "runs", run);
    } catch (error) {
      throw isDuplicate(error) ? new StaleWriteError(`Run ${run.id} already exists`) : error;
    }
    await insert(tx, "run_states", { runId: run.id, state });
    return;
  }
  // The row stays locked until the transaction ends, so event numbers cannot clash either.
  const { rows } = await tx.query(
    `update runs set status = $3, step_id = $4, updated_at = $5, finished_at = $6, outcome = $7, pins = $8, revision = $9
     where id = $1 and revision = $2 returning id`,
    [run.id, readRevision, run.status, run.stepId, run.updatedAt, run.finishedAt, run.outcome, JSON.stringify(run.pins), run.revision],
  );
  if (rows.length === 0) throw new StaleWriteError(`Run ${run.id} was saved by someone else`);
  await tx.query(`update run_states set state = $2 where run_id = $1`, [run.id, JSON.stringify(state)]);
}

async function finishTask(tx: Queries, { at, run, finishTask: finish, dropTasks }: Change) {
  if (finish) {
    const { task, status, error = null, runAfter } = finish;
    const { rows } = await tx.query(
      `update tasks set status = $4, last_error = $5, run_after = $6, finished_at = $7, lease_owner = null, lease_until = null
       where id = $1 and status = 'leased' and lease_owner = $2 and attempt = $3 returning id`,
      [task.id, task.leaseOwner, task.attempt, status, error, runAfter ?? task.runAfter, status === "queued" ? null : at],
    );
    if (rows.length === 0) throw new StaleWriteError(`Task ${task.id} is no longer held by ${task.leaseOwner}`);
    await tx.query(`delete from spend_reservations where task_id = $1`, [task.id]);
  }
  if (dropTasks) {
    await tx.query(`update tasks set status = 'dropped', finished_at = $2 where run_id = $1 and status = 'queued'`, [run.id, at]);
  }
}

async function closeApproval(tx: Queries, { closeApproval: closing }: Change) {
  if (!closing) return;
  const { id, status, decidedBy, decidedAt, note } = closing;
  const { rows } = await tx.query(
    `update approvals set status = $2, decided_by = $3, decided_at = $4, note = $5 where id = $1 and status = 'pending' returning id`,
    [id, status, decidedBy, decidedAt, note],
  );
  if (rows.length === 0) throw new StaleWriteError(`Approval ${id} is already closed`);
}

async function addRecords(tx: Queries, { at, run, events, enqueue, modelCall, newApproval }: Change) {
  const { rows } = await tx.query<{ last: number }>(`select coalesce(max(sequence), 0) as last from run_events where run_id = $1`, [run.id]);
  let sequence = Number(rows[0].last);
  for (const event of events) await insert(tx, "run_events", { ...event, runId: run.id, sequence: ++sequence });
  if (enqueue) await insert(tx, "tasks", { ...enqueue, runId: run.id, createdAt: at });
  if (modelCall) await insert(tx, "model_calls", modelCall);
  if (newApproval) await insert(tx, "approvals", newApproval);
}
