create table if not exists public.lookup_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  route text not null check (route in ('LINE', '音れん')),
  direction text not null default '',
  input text not null,
  output text not null default ''
);

create index if not exists lookup_events_created_at_idx
  on public.lookup_events (created_at desc);

create table if not exists public.lookup_reviews (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  event_id uuid references public.lookup_events (id) on delete set null,
  phrase text not null,
  kind text not null check (kind in ('pronunciation', 'translation')),
  note text not null default '',
  status text not null default 'open' check (status in ('open', 'confirmed', 'shipped'))
);

create table if not exists public.lookup_overrides (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  phrase text not null unique,
  readings jsonb not null default '[]'::jsonb,
  japanese text,
  active boolean not null default true
);

alter table public.lookup_events enable row level security;
alter table public.lookup_reviews enable row level security;
alter table public.lookup_overrides enable row level security;
