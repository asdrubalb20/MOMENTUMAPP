-- Momentum: sincronización de la agenda con Google Calendar en los dos sentidos.
alter table public.appointments drop constraint if exists appointments_duration_min_check;
alter table public.appointments add constraint appointments_duration_min_check check (duration_min between 5 and 1440);
alter table public.appointments
  add column if not exists google_event_id text,
  add column if not exists google_etag text,
  add column if not exists google_dirty boolean not null default false,
  add column if not exists changed_at timestamptz not null default now();
create unique index if not exists appointments_google_event on public.appointments(fisio_id, google_event_id) where google_event_id is not null;

alter table public.google_tokens
  add column if not exists calendar_id text,
  add column if not exists needs_reconnect boolean not null default false,
  add column if not exists last_sync timestamptz,
  add column if not exists last_full timestamptz,
  add column if not exists last_error text,
  add column if not exists lock_until timestamptz;
-- los tokens solo los usa el servidor
drop policy if exists "own google token" on public.google_tokens;
revoke all on public.google_tokens from anon, authenticated;

create table public.google_deletes (
  id bigint generated always as identity primary key,
  fisio_id uuid not null references auth.users(id) on delete cascade,
  event_id text not null
);
create table public.google_oauth_states (
  nonce text primary key,
  fisio_id uuid not null references auth.users(id) on delete cascade,
  origin text not null,
  expires_at timestamptz not null default now() + interval '10 minutes'
);
alter table public.google_deletes enable row level security;
alter table public.google_oauth_states enable row level security;
revoke all on public.google_deletes, public.google_oauth_states from anon, authenticated;

-- lo que cambia una persona en la app queda marcado para subir a Google; lo que trae la sincronización, no
create or replace function public.mark_google_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.google_event_id is not null and exists (select 1 from auth.users where id = old.fisio_id) then
      insert into public.google_deletes(fisio_id, event_id) values (old.fisio_id, old.google_event_id);
    end if;
    return old;
  end if;
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    new.google_event_id := null; new.google_etag := null; new.google_dirty := true; new.changed_at := now();
    return new;
  end if;
  new.google_event_id := old.google_event_id; new.google_etag := old.google_etag;
  new.google_dirty := old.google_dirty; new.changed_at := old.changed_at;
  if (new.fisio_id, new.date, new.time, new.duration_min, new.status, new.patient_name)
     is distinct from (old.fisio_id, old.date, old.time, old.duration_min, old.status, old.patient_name) then
    new.google_dirty := true; new.changed_at := clock_timestamp();
    if new.fisio_id <> old.fisio_id then
      if old.google_event_id is not null then
        insert into public.google_deletes(fisio_id, event_id) values (old.fisio_id, old.google_event_id);
      end if;
      new.google_event_id := null; new.google_etag := null;
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.mark_google_change() from public, anon, authenticated;
create trigger mark_google_change before insert or update or delete on public.appointments
  for each row execute function public.mark_google_change();

-- Google sí permite cruces: lo que llega de allá se muestra, no se rechaza
create or replace function public.check_appointment_overlap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or new.status in ('cancelada','no_asistio') then return new; end if;
  if tg_op = 'UPDATE' and new.fisio_id = old.fisio_id and new.date = old.date and new.time = old.time
     and new.duration_min = old.duration_min and old.status not in ('cancelada','no_asistio') then return new; end if;
  perform pg_advisory_xact_lock(hashtext(new.fisio_id::text || new.date::text));
  if exists (select 1 from public.appointments a
     where a.fisio_id = new.fisio_id and a.date = new.date and a.id <> new.id
       and a.status not in ('cancelada','no_asistio')
       and (a.date + a.time) < (new.date + new.time) + make_interval(mins => new.duration_min)
       and (new.date + new.time) < (a.date + a.time) + make_interval(mins => a.duration_min)) then
    raise exception 'CITA_CRUZADA';
  end if;
  return new;
end $$;
