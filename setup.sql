-- Miu & PMinh notes: run this once in Supabase > SQL Editor > New query > Run

create table if not exists public.notes (
  id         uuid primary key default gen_random_uuid(),
  from_who   text not null check (from_who in ('miu','pminh')),
  to_who     text not null check (to_who in ('miu','pminh')),
  kind       text not null check (kind in ('food','wish')),
  text       text not null check (char_length(text) between 1 and 400),
  paper      text not null default 'milk',
  sticker    text not null default 'heart',
  hunger     int  not null default 3 check (hunger between 1 and 5),
  done       boolean not null default false,
  loved      boolean not null default false,
  at         bigint not null,
  edited_at  bigint
);

create index if not exists notes_at_idx on public.notes (at desc);

-- Open access: anyone who opens the website can read, add, edit and delete notes.
alter table public.notes enable row level security;

drop policy if exists "notes read"   on public.notes;
drop policy if exists "notes insert" on public.notes;
drop policy if exists "notes update" on public.notes;
drop policy if exists "notes delete" on public.notes;

create policy "notes read"   on public.notes for select to anon, authenticated using (true);
create policy "notes insert" on public.notes for insert to anon, authenticated with check (true);
create policy "notes update" on public.notes for update to anon, authenticated using (true) with check (true);
create policy "notes delete" on public.notes for delete to anon, authenticated using (true);

-- Live updates, so a new note shows up on the other phone right away.
alter table public.notes replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.notes;
exception when duplicate_object then null;
end $$;
