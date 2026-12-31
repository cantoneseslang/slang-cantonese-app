-- 発音チェックの利用回数・テスト結果ログと、不正アクセス・攻撃監視ログ。
create table if not exists public.pronunciation_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null check (action in ('check', 'test_complete', 'tts')),
  language text not null default 'cantonese' check (language in ('cantonese', 'mandarin')),
  mode text not null default 'single' check (mode in ('single', 'double', 'test')),
  target_text text not null default '',
  passed boolean,
  score integer,
  duration_ms integer,
  created_at timestamptz not null default now()
);

comment on table public.pronunciation_usage is '発音チェックツールの利用回数・テスト結果ログ';

create index if not exists pronunciation_usage_user_action_created_idx
  on public.pronunciation_usage (user_id, action, created_at desc);

create index if not exists pronunciation_usage_created_idx
  on public.pronunciation_usage (created_at desc);

alter table public.pronunciation_usage enable row level security;

revoke all on table public.pronunciation_usage from anon, authenticated;
grant select, insert on table public.pronunciation_usage to authenticated;
grant all on table public.pronunciation_usage to service_role;

drop policy if exists pronunciation_usage_select_own on public.pronunciation_usage;
create policy pronunciation_usage_select_own
  on public.pronunciation_usage
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists pronunciation_usage_insert_own on public.pronunciation_usage;
create policy pronunciation_usage_insert_own
  on public.pronunciation_usage
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

-- 不正ログイン・Bot失敗・管理画面/API不正アクセス監視ログ。
create table if not exists public.security_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  severity text not null default 'warn' check (severity in ('info', 'warn', 'critical')),
  identifier text,
  user_id uuid references auth.users (id) on delete set null,
  ip_address text not null default 'unknown',
  user_agent text not null default '',
  path text not null default '',
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

comment on table public.security_events is '不正ログイン・攻撃・不正アクセス監視ログ';

create index if not exists security_events_created_idx
  on public.security_events (created_at desc);

create index if not exists security_events_type_created_idx
  on public.security_events (event_type, created_at desc);

create index if not exists security_events_ip_created_idx
  on public.security_events (ip_address, created_at desc);

alter table public.security_events enable row level security;

revoke all on table public.security_events from anon, authenticated;
grant all on table public.security_events to service_role;
