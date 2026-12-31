create table if not exists public.phrase_examples (
  phrase text primary key,
  cantonese text not null,
  japanese text not null default '',
  full_text text not null,
  created_at timestamptz not null default now()
);

alter table public.phrase_examples enable row level security;
