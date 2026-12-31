-- メール登録のユーザーネーム照合。本番には 2026-11-20 に作成済み。
create table if not exists public.user_usernames (
  username text primary key,
  email text not null,
  user_id uuid references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.user_usernames is 'ログイン用のユーザーネームとメールの対応';

create index if not exists user_usernames_user_id_idx on public.user_usernames (user_id);

alter table public.user_usernames enable row level security;

revoke all on table public.user_usernames from anon, authenticated;
