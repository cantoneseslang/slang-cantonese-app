-- 広東語クイズの順位。本番の Supabase に同じ内容を適用する。
create table if not exists public.learn_ranks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete cascade,
  player_key text unique,
  display_name text not null default '匿名',
  show_name boolean not null default true,
  correct_total integer not null default 0,
  answer_total integer not null default 0,
  best_streak integer not null default 0,
  quiz_count integer not null default 0,
  correct_at timestamptz not null default now(),
  streak_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint learn_ranks_owner check (
    (user_id is not null and player_key is null)
    or (user_id is null and player_key is not null and char_length(player_key) = 36)
  ),
  constraint learn_ranks_totals check (
    correct_total >= 0
    and correct_total <= 1000000
    and answer_total >= correct_total
    and answer_total <= 1000000
    and best_streak >= 0
    and best_streak <= 10000
    and quiz_count >= 0
    and quiz_count <= 1000000
  )
);

create index if not exists learn_ranks_correct_idx
  on public.learn_ranks (correct_total desc, correct_at asc);

create index if not exists learn_ranks_streak_idx
  on public.learn_ranks (best_streak desc, streak_at asc);

create table if not exists public.learn_rank_events (
  session_id text primary key check (char_length(session_id) between 32 and 40),
  rank_id uuid not null references public.learn_ranks (id) on delete cascade,
  correct integer not null check (correct >= 0 and correct <= 100),
  total integer not null check (total >= correct and total <= 100),
  created_at timestamptz not null default now()
);

create table if not exists public.learn_rank_shares (
  id text primary key check (id ~ '^[0-9a-f]{10}$'),
  card jsonb not null,
  created_at timestamptz not null default now()
);

comment on table public.learn_ranks is '広東語クイズの順位。正解数と連続日数';
comment on table public.learn_rank_shares is '共有した時点の順位の絵';

alter table public.learn_ranks enable row level security;
alter table public.learn_rank_events enable row level security;
alter table public.learn_rank_shares enable row level security;

revoke all on table public.learn_ranks from anon, authenticated;
revoke all on table public.learn_rank_events from anon, authenticated;
revoke all on table public.learn_rank_shares from anon, authenticated;
