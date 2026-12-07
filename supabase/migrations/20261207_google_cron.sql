-- Revisa Google cada 2 minutos. El secreto se genera aquí y solo lo lee el servidor.
create extension if not exists pg_cron;
create extension if not exists pg_net;
insert into public.app_config(key, value)
  values ('cron_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
  on conflict (key) do nothing;
select cron.schedule('google-sync', '*/2 * * * *', $$
  select net.http_post(
    url := 'https://xguouudyrveqfpjsaujl.supabase.co/functions/v1/google-sync',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select value from public.app_config where key='cron_secret')),
    body := '{"action":"cron"}'::jsonb, timeout_milliseconds := 50000)
  where exists (select 1 from public.google_tokens where refresh_token is not null and not needs_reconnect);
$$);
