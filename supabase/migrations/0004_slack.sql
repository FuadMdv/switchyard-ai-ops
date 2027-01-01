-- Approvals in Slack. Only the server reads these tables: there are no policies and no grants.

-- Who is who in Slack. An administrator adds the lines, so nobody becomes an approver by changing a Slack profile.
create table slack_users (
  slack_user_id text primary key check (slack_user_id ~ '^[UW][A-Z0-9]{2,20}$'),
  person_id text not null unique references people on delete cascade
);

-- One message for each request.
create table slack_messages (
  approval_id text primary key references approvals on delete cascade,
  channel text,
  message_ts text,                           -- Slack's own id of the message, null until it is sent
  shown_status approval_status not null default 'pending',
  busy_until timestamptz not null,           -- a worker is on it; after a crash or an error the next one tries again
  check ((channel is null) = (message_ts is null))
);

alter table slack_users enable row level security;
alter table slack_messages enable row level security;
revoke all on slack_users, slack_messages from anon, authenticated;
