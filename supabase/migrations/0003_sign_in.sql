-- Sign-in with an email and a password. Only the server reads these tables: there are no policies and no grants.

create table accounts (
  person_id text primary key references people on delete cascade,
  email text not null unique check (email = lower(email) and email like '%_@_%'),
  password_hash text not null,               -- scrypt, with a salt of its own
  failed_tries integer not null default 0 check (failed_tries >= 0),
  locked_until timestamptz
);

create table sessions (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'), -- the token itself is only in the browser
  person_id text not null references accounts on delete cascade,
  expires_at timestamptz not null
);
create index on sessions (person_id);

alter table accounts enable row level security;
alter table sessions enable row level security;
revoke all on accounts, sessions from anon, authenticated;
