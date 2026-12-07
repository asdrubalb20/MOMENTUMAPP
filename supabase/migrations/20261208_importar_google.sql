-- Citas traídas del Google personal: se recuerda el evento de origen para no traerlo dos veces.
alter table public.appointments add column if not exists google_source_id text;
create unique index if not exists appointments_google_source on public.appointments(google_source_id);
