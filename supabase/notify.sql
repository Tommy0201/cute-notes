-- Email notifications: after a note is inserted, call the notify-note Edge Function.
-- Run after setup.sql. Already applied to the Cute Notes project.

alter table public.notes add column if not exists created_at  timestamptz not null default now();
alter table public.notes add column if not exists notified_at timestamptz;

create extension if not exists pg_net with schema extensions;

create or replace function public.notify_new_note()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform net.http_post(
    url := 'https://ceohjdhcadcicqdjjuom.supabase.co/functions/v1/notify-note',
    body := jsonb_build_object('id', new.id),
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 10000
  );
  return new;
end;
$$;

revoke all on function public.notify_new_note() from public, anon, authenticated;

drop trigger if exists notes_notify on public.notes;
create trigger notes_notify
  after insert on public.notes
  for each row execute function public.notify_new_note();
