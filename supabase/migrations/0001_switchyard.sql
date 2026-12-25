-- Switchyard: runs, queue, history, approvals, prompts and evals.
-- Only the server writes. People sign in and read, each what their role allows. The rules that protect money and the
-- history are repeated here as constraints and triggers, so a bug in the server cannot get around them.

create type person_role as enum ('viewer', 'operator', 'approver');
create type run_status as enum ('queued', 'running', 'retrying', 'waiting_approval', 'approval_expired', 'budget_hold',
  'completed', 'rejected', 'canceled', 'failed', 'dead_letter');
create type task_status as enum ('queued', 'leased', 'done', 'dead', 'dropped');
create type approval_status as enum ('pending', 'approved', 'rejected', 'expired', 'superseded');
create type answer_source as enum ('recorded', 'live');

create table people (
  id text primary key,
  auth_id uuid unique,                       -- the user id from Supabase Auth
  name text not null,
  title text not null,
  role person_role not null
);

create table runs (
  id text primary key,
  workflow_id text not null,
  workflow_version integer not null check (workflow_version > 0),
  claim_id text not null,
  status run_status not null,
  step_id text not null,
  started_by text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  finished_at timestamptz,
  outcome text,
  pins jsonb not null,
  revision integer not null check (revision > 0)
);
create index on runs (created_at);
create index on runs (status);

-- What each step returned, with customer data in it. Kept apart from `runs` because viewers may not read it.
create table run_states (
  run_id text primary key references runs on delete restrict,
  state jsonb not null
);

create table run_events (
  run_id text not null references runs on delete restrict,
  sequence integer not null check (sequence > 0),
  at timestamptz not null,
  type text not null,
  step_id text,
  actor text not null,
  attempt integer,
  data jsonb not null,                       -- already redacted by the server
  primary key (run_id, sequence)
);

create table tasks (
  id text primary key,
  run_id text not null references runs on delete restrict,
  step_id text not null,
  status task_status not null default 'queued',
  attempt integer not null default 0 check (attempt >= 0),
  max_attempts integer not null check (max_attempts > 0),
  run_after timestamptz not null,
  lease_owner text,
  lease_until timestamptz,
  last_error text,
  created_at timestamptz not null,
  finished_at timestamptz,
  check ((status = 'leased') = (lease_owner is not null and lease_until is not null))
);
-- One open task per run, so two workers can never move the same run.
create unique index one_open_task on tasks (run_id) where status in ('queued', 'leased');
create index due_tasks on tasks (run_after) where status in ('queued', 'leased');

create table model_calls (
  id text primary key,
  run_id text not null references runs on delete restrict,
  workflow_id text not null,
  step_id text not null,
  attempt integer not null,
  prompt_id text not null,
  prompt_version integer not null,
  model text not null,
  usage jsonb not null,
  cost_nanos bigint not null check (cost_nanos >= 0),
  latency_ms integer not null check (latency_ms >= 0),
  source answer_source not null,
  accepted boolean not null,
  at timestamptz not null
);
create index on model_calls (workflow_id, at);
create index on model_calls (run_id);

-- Money set aside for calls in progress. It counts against the budget until the task ends or its lease runs out.
create table spend_reservations (
  task_id text primary key references tasks on delete cascade,
  workflow_id text not null,
  day date not null,
  amount_nanos bigint not null check (amount_nanos >= 0),
  expires_at timestamptz not null
);

create table approvals (
  id text primary key,
  run_id text not null references runs on delete restrict,
  step_id text not null,
  action jsonb not null,
  action_hash text not null check (action_hash ~ '^[0-9a-f]{64}$'),
  reason text not null,
  requested_by text not null,
  requested_at timestamptz not null,
  expires_at timestamptz not null check (expires_at > requested_at),
  status approval_status not null default 'pending',
  decided_by text references people on delete restrict,
  decided_at timestamptz,
  note text,
  check ((status in ('approved', 'rejected')) = (decided_by is not null)),
  check (status <> 'approved' or decided_at < expires_at)
);
create index on approvals (run_id);
create unique index one_open_request on approvals (run_id) where status = 'pending';

create table prompt_versions (
  prompt_id text not null,
  version integer not null check (version > 0),
  system text not null,
  note text not null,
  created_by text not null,
  created_at timestamptz not null,
  checksum text not null,
  primary key (prompt_id, version)
);

create table releases (
  id text primary key,
  prompt_id text not null,
  version integer not null,
  model text not null,
  kind text not null check (kind in ('first', 'promote', 'rollback')),
  by text not null,
  at timestamptz not null,
  reason text not null,
  eval_run_id text,
  position bigint generated always as identity,
  foreign key (prompt_id, version) references prompt_versions on delete restrict,
  check (kind <> 'promote' or eval_run_id is not null)
);
create index on releases (prompt_id, position);

create table eval_runs (
  id text primary key,
  prompt_id text not null,
  prompt_version integer not null,
  prompt_checksum text not null,
  model text not null,
  dataset_checksum text not null,
  source answer_source not null,
  started_by text not null,
  at timestamptz not null,
  results jsonb not null,
  position bigint generated always as identity,
  foreign key (prompt_id, prompt_version) references prompt_versions on delete restrict
);
alter table releases add foreign key (eval_run_id) references eval_runs on delete restrict;

-- History, costs, prompts, releases and eval results are only ever added, by anyone, the table owner included.
create function refuse_change() returns trigger language plpgsql as $$
begin
  raise exception '% cannot be changed', tg_table_name;
end $$;

do $$
declare
  kept text;
begin
  foreach kept in array array['run_events', 'model_calls', 'prompt_versions', 'releases', 'eval_runs'] loop
    execute format('create trigger keep_%1$s before update or delete or truncate on %1$I for each statement execute function refuse_change()', kept);
  end loop;
end $$;

-- A request is decided once, by an approver who did not ask for it, and the agreed action never changes.
create function guard_approval() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then raise exception 'A request starts as pending'; end if;
    return new;
  end if;
  if old.status <> 'pending' then raise exception 'This request is already closed'; end if;
  if (new.id, new.run_id, new.step_id, new.action, new.action_hash, new.reason, new.requested_by, new.requested_at, new.expires_at)
     is distinct from
     (old.id, old.run_id, old.step_id, old.action, old.action_hash, old.reason, old.requested_by, old.requested_at, old.expires_at) then
    raise exception 'The requested action cannot be changed';
  end if;
  if new.decided_by is not null then
    if not exists (select 1 from people where id = new.decided_by and role = 'approver') then
      raise exception 'Only an approver can decide';
    end if;
    if new.decided_by = new.requested_by or new.decided_by = (select started_by from runs where id = new.run_id) then
      raise exception 'Nobody can decide their own request';
    end if;
  end if;
  return new;
end $$;
create trigger guard_approval before insert or update on approvals for each row execute function guard_approval();
create trigger keep_approvals before delete or truncate on approvals for each statement execute function refuse_change();

create function my_role() returns person_role language sql stable security definer set search_path = public as $$
  select role from people where auth_id = auth.uid()
$$;

do $$
declare
  readable text;
begin
  foreach readable in array array['people', 'runs', 'run_events', 'tasks', 'model_calls', 'approvals', 'prompt_versions', 'releases', 'eval_runs'] loop
    execute format('alter table %I enable row level security', readable);
    execute format('create policy team_reads on %I for select to authenticated using (my_role() is not null)', readable);
  end loop;
end $$;

alter table run_states enable row level security;
create policy handlers_read on run_states for select to authenticated using (my_role() in ('operator', 'approver'));
-- No policy: only the server looks at money set aside.
alter table spend_reservations enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select on people, runs, run_states, run_events, tasks, model_calls, approvals, prompt_versions, releases, eval_runs to authenticated;
