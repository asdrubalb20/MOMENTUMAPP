-- Momentum: agenda propia del equipo y sesiones con dolor y técnicas.
alter table public.appointments add column if not exists duration_min int not null default 60 check (duration_min between 10 and 240);
alter table public.appointments drop constraint if exists appointments_status_check;
alter table public.appointments add constraint appointments_status_check
  check (status in ('agendada','confirmada','completada','cancelada','no_asistio'));

-- clínica compartida: todo el equipo ve y organiza la agenda
drop policy if exists "fisio gestiona sus citas" on public.appointments;
create policy "equipo gestiona agenda" on public.appointments for all to authenticated
  using (public.is_staff()) with check (public.is_staff() and public.user_is_staff(fisio_id));

-- un fisio no puede tener dos citas activas que se crucen, aunque dos personas agenden a la vez
create or replace function public.check_appointment_overlap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('cancelada','no_asistio') then return new; end if;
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
revoke execute on function public.check_appointment_overlap() from public, anon, authenticated;
create trigger check_appointment_overlap before insert or update on public.appointments
  for each row execute function public.check_appointment_overlap();
create index if not exists appointments_date_idx on public.appointments(date);

alter table public.sessions add column if not exists pain int check (pain between 0 and 10);
alter table public.sessions add column if not exists techniques text[] not null default '{}';
alter table public.sessions add column if not exists appointment_id uuid references public.appointments(id) on delete set null;
