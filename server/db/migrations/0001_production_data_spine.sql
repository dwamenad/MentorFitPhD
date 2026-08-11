create table if not exists users (
  id text primary key,
  email text not null unique,
  name text not null,
  password_hash text,
  google_subject text unique,
  plan text not null default 'free',
  subscription_status text not null default 'inactive',
  stripe_customer_id text,
  stripe_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists users_stripe_customer_idx on users (stripe_customer_id);

create table if not exists sessions (
  token text primary key,
  user_id text not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists sessions_user_idx on sessions (user_id);
create index if not exists sessions_expires_idx on sessions (expires_at);

create table if not exists workspaces (
  user_id text primary key references users(id) on delete cascade,
  state jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists student_profiles (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  workspace_user_id text references workspaces(user_id) on delete cascade,
  profile jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists professors (
  id text primary key,
  user_id text references users(id) on delete cascade,
  identity_resolution jsonb,
  source_summary jsonb,
  urls jsonb,
  profile jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists professor_sources (
  id text primary key,
  professor_id text not null references professors(id) on delete cascade,
  source text not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists professor_publications (
  id text primary key,
  professor_id text not null references professors(id) on delete cascade,
  publication jsonb not null
);

create table if not exists matches (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  professor_id text not null,
  result jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists match_audits (
  id text primary key,
  match_id text not null references matches(id) on delete cascade,
  score_audit jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists shortlists (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  professor_ids jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists comparison_sets (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  professor_ids jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists discovery_runs (
  id text primary key,
  user_id text references users(id) on delete set null,
  discovery_meta jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists manual_ingests (
  id text primary key,
  user_id text references users(id) on delete set null,
  url text not null,
  preview jsonb,
  result jsonb,
  created_at timestamptz not null default now()
);

create table if not exists api_cache (
  source text not null,
  input_hash text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status text not null,
  error jsonb,
  constraint api_cache_source_hash_idx unique (source, input_hash)
);

create index if not exists api_cache_expires_idx on api_cache (expires_at);
