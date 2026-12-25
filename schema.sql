-- Выполните целиком в Supabase: SQL Editor -> New query -> Run

create table public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  legacy_id text,
  date date not null,
  pair text not null,
  dir text,
  risk numeric,
  rr numeric,
  outcome text,
  ret numeric not null,
  session text,
  setup text,
  account text,
  note text,
  photos jsonb not null default '[]',
  created_at timestamptz not null default now(),
  unique (user_id, legacy_id)
);

alter table public.trades enable row level security;

create policy "own trades" on public.trades
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Приватное хранилище фото: каждый видит только папку со своим id
insert into storage.buckets (id, name, public) values ('shots', 'shots', false)
on conflict (id) do nothing;

create policy "shots read" on storage.objects for select to authenticated
  using (bucket_id = 'shots' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "shots insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'shots' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "shots delete" on storage.objects for delete to authenticated
  using (bucket_id = 'shots' and (storage.foldername(name))[1] = auth.uid()::text);
