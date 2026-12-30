-- LFSHK 広東語ページの学習記録。本人だけが読み書きできる。
create table if not exists public.learning_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  page_slug text not null,
  item_key text not null,
  status text not null default 'done',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, page_slug, item_key)
);

comment on table public.learning_progress is '広東語ページの学習完了記録';

create index if not exists learning_progress_user_page_idx
  on public.learning_progress (user_id, page_slug);

alter table public.learning_progress enable row level security;

revoke all on table public.learning_progress from anon, authenticated;
grant select, insert, update, delete on table public.learning_progress to authenticated;
grant all on table public.learning_progress to service_role;

drop policy if exists learning_progress_select_own on public.learning_progress;
create policy learning_progress_select_own
  on public.learning_progress
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists learning_progress_insert_own on public.learning_progress;
create policy learning_progress_insert_own
  on public.learning_progress
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists learning_progress_update_own on public.learning_progress;
create policy learning_progress_update_own
  on public.learning_progress
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists learning_progress_delete_own on public.learning_progress;
create policy learning_progress_delete_own
  on public.learning_progress
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
