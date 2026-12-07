-- La unidad atiende hasta 3 pacientes a la vez (entre todos los fisios).
create or replace function public.unit_capacity() returns int language sql immutable set search_path = public as $$ select 3 $$;

create or replace function public.check_appointment_overlap() returns trigger
language plpgsql security definer set search_path = public as $$
declare ini timestamp := new.date + new.time; fin timestamp := new.date + new.time + make_interval(mins => new.duration_min); pico int;
begin
  -- lo que llega de Google se muestra aunque exceda el cupo; no se rechaza
  if auth.uid() is null or new.status in ('cancelada','no_asistio') then return new; end if;
  if tg_op = 'UPDATE' and new.date = old.date and new.time = old.time and new.duration_min = old.duration_min
     and new.patient_id is not distinct from old.patient_id and old.status not in ('cancelada','no_asistio') then return new; end if;
  perform pg_advisory_xact_lock(hashtext('agenda' || new.date::text));

  if new.patient_id is not null and exists (select 1 from public.appointments a
     where a.patient_id = new.patient_id and a.date = new.date and a.id <> new.id and a.status not in ('cancelada','no_asistio')
       and a.date + a.time < fin and ini < a.date + a.time + make_interval(mins => a.duration_min)) then
    raise exception 'PACIENTE_REPETIDO';
  end if;

  -- mayor número de pacientes simultáneos en algún momento de la cita nueva
  with o as (
    select greatest(a.date + a.time, ini) i, a.date + a.time + make_interval(mins => a.duration_min) f
    from public.appointments a
    where a.date = new.date and a.id <> new.id and a.status not in ('cancelada','no_asistio')
      and a.date + a.time < fin and ini < a.date + a.time + make_interval(mins => a.duration_min))
  select coalesce(max(n), 0) into pico from (select (select count(*) from o b where b.i <= a.i and a.i < b.f) n from o a) x;
  if pico >= public.unit_capacity() then raise exception 'CUPO_LLENO'; end if;
  return new;
end $$;
revoke execute on function public.check_appointment_overlap() from public, anon, authenticated;
