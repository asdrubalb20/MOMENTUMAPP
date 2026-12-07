import { createClient } from 'jsr:@supabase/supabase-js@2';

const REDIRECT_URI = 'https://xguouudyrveqfpjsaujl.supabase.co/functions/v1/google-oauth-callback';
const APP = 'https://momentumapp-alpha.vercel.app';
const volver = (origin: string, r: string) => new Response(null, { status: 302, headers: { Location: `${origin}/fisio?gcal=${r}` } });

Deno.serve(async (req: Request) => {
  let origin = APP;
  try {
    const q = new URL(req.url).searchParams;
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    // el "state" es un código de un solo uso que creó la app para este fisio
    const { data: st } = await db.from('google_oauth_states').delete().eq('nonce', q.get('state') || '').gt('expires_at', new Date().toISOString()).select('*').maybeSingle();
    if (!st) return volver(origin, 'vencido');
    origin = st.origin;
    const code = q.get('code');
    if (!code) return volver(origin, 'cancelado');

    const { data: cfg } = await db.from('app_config').select('key,value');
    const c = Object.fromEntries((cfg || []).map((r: any) => [r.key, r.value]));
    const tr = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code, client_id: c.google_client_id, client_secret: c.google_client_secret, redirect_uri: REDIRECT_URI, grant_type: 'authorization_code' }) });
    const tok = await tr.json();
    if (!tr.ok || !tok.refresh_token) { console.error('oauth', tok.error); return volver(origin, 'error'); }
    const sc = String(tok.scope || '');
    if (!sc.includes('calendar.app.created') || !sc.includes('calendar.events.readonly')) return volver(origin, 'permisos');

    let email = '';
    try { email = JSON.parse(atob(tok.id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email || ''; } catch (_) { /* sin correo */ }
    const { data: prev } = await db.from('google_tokens').select('email,calendar_id').eq('fisio_id', st.fisio_id).maybeSingle();
    const { error } = await db.from('google_tokens').upsert({
      fisio_id: st.fisio_id, access_token: tok.access_token, refresh_token: tok.refresh_token, email,
      expiry: new Date(Date.now() + (tok.expires_in || 3600) * 1000).toISOString(), updated_at: new Date().toISOString(),
      calendar_id: prev && prev.email === email ? prev.calendar_id : null, // otra cuenta: calendario nuevo
      needs_reconnect: false, last_error: null, last_full: null, lock_until: null,
    });
    if (error) { console.error('oauth bd', error.message); return volver(origin, 'error'); }
    return volver(origin, 'ok');
  } catch (e) {
    console.error('oauth', String(e));
    return volver(origin, 'error');
  }
});
