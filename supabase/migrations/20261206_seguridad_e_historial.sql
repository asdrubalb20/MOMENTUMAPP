-- Momentum: cierre de permisos, invitaciones de equipo e historial de evaluaciones.

-- ───────── 1. Roles: nadie puede asignarse su propio rol ─────────
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as
$$ select role from public.profiles where id = auth.uid() $$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.profiles where id = auth.uid() and role in ('fisio','admin')) $$;

create or replace function public.user_is_staff(uid uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.profiles where id = uid and role in ('fisio','admin')) $$;

create or replace function public.is_my_patient(pid uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select public.is_staff() and exists (select 1 from public.patients where id = pid and fisio_id = auth.uid()) $$;

create or replace function public.is_me_patient(pid uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.patients where id = pid and user_id = auth.uid()) $$;

-- solo el equipo necesita esta lista; incluye admins que también atienden
create or replace function public.list_fisios() returns table(id uuid, name text)
language sql stable security definer set search_path = public as
$$ select p.id, p.name from public.profiles p
   where p.role in ('fisio','admin') and public.is_staff() order by p.name $$;
revoke execute on function public.list_fisios() from public, anon;
grant execute on function public.list_fisios() to authenticated;

revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (name, cedula, dob, phone, avatar_url) on public.profiles to authenticated;

-- ───────── 2. Invitaciones de un solo uso para el equipo ─────────
create table public.staff_invites (
  code_hash  text primary key,
  role       text not null check (role in ('fisio','admin')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by    uuid references auth.users(id) on delete set null,
  used_at    timestamptz
);
alter table public.staff_invites enable row level security;
revoke all on public.staff_invites from anon, authenticated;

create or replace function public.invite_hash(p_code text) returns text
language sql immutable set search_path = public as
$$ select encode(sha256(convert_to(upper(trim(coalesce(p_code,''))), 'UTF8')), 'hex') $$;

create or replace function public.create_staff_invite(p_role text default 'fisio') returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if public.my_role() is distinct from 'admin' then raise exception 'Solo un administrador puede invitar'; end if;
  c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  insert into public.staff_invites(code_hash, role, created_by) values (public.invite_hash(c), p_role, auth.uid());
  return c;
end $$;
revoke execute on function public.create_staff_invite(text) from public, anon;
grant execute on function public.create_staff_invite(text) to authenticated;

create or replace function public.check_staff_invite(p_code text) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.staff_invites
   where code_hash = public.invite_hash(p_code) and used_at is null and expires_at > now()) $$;
revoke execute on function public.check_staff_invite(text) from public;
grant execute on function public.check_staff_invite(text) to anon, authenticated;

-- El rol que mande el navegador se ignora: solo cuenta una invitación válida.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_role text; v_dob date; m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  begin v_dob := nullif(m->>'dob','')::date; exception when others then v_dob := null; end;
  if coalesce(m->>'invite_code','') <> '' then
    update public.staff_invites set used_at = now(), used_by = new.id
     where code_hash = public.invite_hash(m->>'invite_code') and used_at is null and expires_at > now()
    returning role into v_role;
  end if;
  insert into public.profiles (id, role, name, cedula, dob, phone)
  values (new.id, coalesce(v_role,'paciente'), coalesce(nullif(m->>'name',''),'Usuario'), m->>'cedula', v_dob, m->>'phone')
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- cuentas antiguas que quedaron sin perfil
insert into public.profiles (id, role, name, cedula, phone)
select u.id, 'paciente', coalesce(nullif(u.raw_user_meta_data->>'name',''),'Usuario'), u.raw_user_meta_data->>'cedula', u.raw_user_meta_data->>'phone'
from auth.users u where not exists (select 1 from public.profiles p where p.id = u.id);

-- ───────── 3. Reglas por tabla: "ser el fisio_id" ya no basta, hay que ser del equipo ─────────
drop policy "fisio manages patients" on public.patients;
drop policy "fisio reads unassigned patients" on public.patients;
drop policy "fisio claims patient" on public.patients;

drop policy "fisio manages sessions" on public.sessions;
create policy "equipo gestiona sesiones" on public.sessions for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy "fisio manages appointments" on public.appointments;
create policy "fisio gestiona sus citas" on public.appointments for all to authenticated
  using (fisio_id = auth.uid() and public.is_staff()) with check (fisio_id = auth.uid() and public.is_staff());

drop policy "fisio manages videos" on public.videos;
create policy "fisio gestiona sus videos" on public.videos for all to authenticated
  using (fisio_id = auth.uid() and public.is_staff()) with check (fisio_id = auth.uid() and public.is_staff());

drop policy "fisio manages own exercises" on public.custom_exercises;
create policy "fisio gestiona sus ejercicios" on public.custom_exercises for all to authenticated
  using (fisio_id = auth.uid() and public.is_staff()) with check (fisio_id = auth.uid() and public.is_staff());

-- el paciente solo puede notificar al equipo; el equipo, a cualquiera
drop policy "insert notifications" on public.notifications;
create policy "crear notificaciones" on public.notifications for insert to authenticated
  with check (public.is_staff() or public.user_is_staff(user_id));

-- cada quien solo toca su propia foto
drop policy "avatars auth insert" on storage.objects;
drop policy "avatars auth update" on storage.objects;
create policy "avatars auth insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and name like auth.uid()::text || '.%');
create policy "avatars auth update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and name like auth.uid()::text || '.%')
  with check (bucket_id = 'avatars' and name like auth.uid()::text || '.%');

-- en su ficha, el paciente solo cambia anamnesis y teléfono
create or replace function public.guard_patient_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_anam jsonb; v_phone text;
begin
  if auth.uid() is not null and not public.is_staff() then
    if tg_op = 'INSERT' then
      new.fisio_id := null; new.plan_sessions := null; new.diagnosis := 'Pendiente de evaluación';
    else
      v_anam := new.anamnesis; v_phone := new.phone;
      new := old; new.anamnesis := v_anam; new.phone := v_phone;
    end if;
  end if;
  new.email := lower(trim(new.email));
  return new;
end $$;
revoke execute on function public.guard_patient_row() from public, anon, authenticated;
create trigger guard_patient_row before insert or update on public.patients
  for each row execute function public.guard_patient_row();
update public.patients set email = lower(trim(email)) where email <> lower(trim(email));
create unique index patients_user_id_key on public.patients(user_id);

-- ───────── 4. Historial de evaluaciones: cada guardado queda, nada se pisa ─────────
create table public.evaluation_history (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.patients(id) on delete cascade,
  fisio_id    uuid references auth.users(id) on delete set null,
  eval_data   jsonb,
  diagnosis   jsonb,
  recorded_at timestamptz not null default now()
);
create index evaluation_history_patient on public.evaluation_history(patient_id, recorded_at desc);
alter table public.evaluation_history enable row level security;
revoke all on public.evaluation_history from anon, authenticated;
grant select on public.evaluation_history to authenticated;
create policy "equipo lee historial" on public.evaluation_history for select to authenticated using (public.is_staff());

create or replace function public.archive_evaluation() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.eval_data is distinct from old.eval_data or new.diagnosis is distinct from old.diagnosis then
    insert into public.evaluation_history(patient_id, fisio_id, eval_data, diagnosis)
    values (new.patient_id, auth.uid(), new.eval_data, new.diagnosis);
  end if;
  return null;
end $$;
revoke execute on function public.archive_evaluation() from public, anon, authenticated;
create trigger archive_evaluation after insert or update on public.evaluations
  for each row execute function public.archive_evaluation();
insert into public.evaluation_history(patient_id, eval_data, diagnosis, recorded_at)
  select patient_id, eval_data, diagnosis, coalesce(updated_at, now()) from public.evaluations;

-- ───────── 5. Ejercicios propios: su id es uuid, no número ─────────
alter table public.completion_logs alter column ex_id type text using ex_id::text;
