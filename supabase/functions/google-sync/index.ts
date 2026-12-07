import { createClient } from 'jsr:@supabase/supabase-js@2';
import { syncFisio, sugerir, deEvento } from './core.ts';

const API = 'https://www.googleapis.com/calendar/v3';
const CALLBACK = 'https://xguouudyrveqfpjsaujl.supabase.co/functions/v1/google-oauth-callback';
const ORIGINS = ['https://momentumapp-alpha.vercel.app', 'http://localhost:3000'];
const SCOPES = 'https://www.googleapis.com/auth/calendar.app.created https://www.googleapis.com/auth/calendar.events.readonly openid email';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (s: number, b: unknown) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

const url = Deno.env.get('SUPABASE_URL')!;
const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const must = (r: any) => { if (r.error) throw new Error('BD: ' + r.error.message); return r.data; };
const config = async () => Object.fromEntries(must(await db.from('app_config').select('key,value')).map((r: any) => [r.key, r.value]));

class Reconectar extends Error {}
async function acceso(t: any, cfg: any) {
  if (t.access_token && t.expiry && new Date(t.expiry).getTime() > Date.now() + 60000) return t.access_token;
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: cfg.google_client_id, client_secret: cfg.google_client_secret, refresh_token: t.refresh_token, grant_type: 'refresh_token' }) });
  const d = await r.json();
  if (d.error === 'invalid_grant') throw new Reconectar('La conexión con Google venció');
  if (!r.ok) throw new Error('Google token ' + r.status);
  must(await db.from('google_tokens').update({ access_token: d.access_token, expiry: new Date(Date.now() + d.expires_in * 1000).toISOString() }).eq('fisio_id', t.fisio_id));
  return d.access_token;
}
const google = (token: string) => async (method: string, path: string, body?: unknown, etag?: string) => {
  const r = await fetch(API + path, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(etag ? { 'If-Match': etag } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401) throw new Reconectar('Google retiró el permiso');
  const txt = await r.text();
  return { ok: r.ok, status: r.status, data: txt ? JSON.parse(txt) : null };
};

function makeStore() {
  const A = () => db.from('appointments');
  let ps: any[] | null = null;
  return {
    byEvent: async (f: string, id: string) => must(await A().select('*').eq('fisio_id', f).eq('google_event_id', id).maybeSingle()),
    byId: async (id: string) => /^[0-9a-f-]{36}$/.test(id) ? must(await A().select('*').eq('id', id).maybeSingle()) : null,
    // solo escribe si nadie tocó la cita en la app mientras tanto
    save: async (a: any, d: any) => must(await A().update(d).eq('id', a.id).eq('changed_at', a.changed_at)),
    pushed: async (a: any, d: any) => {
      const r = must(await A().update(d).eq('id', a.id).eq('fisio_id', a.fisio_id).select('id'));
      // la reasignaron o borraron justo ahora: el evento recién subido sobra
      if (!r.length) { if (d.google_event_id) must(await db.from('google_deletes').insert({ fisio_id: a.fisio_id, event_id: d.google_event_id })); return; }
      must(await A().update({ google_dirty: false }).eq('id', a.id).eq('changed_at', a.changed_at));
    },
    insert: async (d: any) => must(await A().insert(d)),
    patients: async () => ps ??= must(await db.from('patients').select('id,name,email')),
    dirty: async (f: string, hoy: string) => must(await A().select('*').eq('fisio_id', f).eq('google_dirty', true).gte('date', hoy).limit(200)),
    linked: async (f: string, hoy: string) => must(await A().select('*').eq('fisio_id', f).not('google_event_id', 'is', null).in('status', ['agendada', 'confirmada']).gte('date', hoy).limit(500)),
    deletes: async (f: string) => must(await db.from('google_deletes').select('*').eq('fisio_id', f)),
    deleteDone: async (id: number) => must(await db.from('google_deletes').delete().eq('id', id)),
    resetCalendar: async (f: string, cal: string, hoy: string) => {
      must(await db.from('google_tokens').update({ calendar_id: cal }).eq('fisio_id', f));
      must(await db.from('google_deletes').delete().eq('fisio_id', f));
      must(await A().update({ google_event_id: null, google_etag: null }).eq('fisio_id', f));
      must(await A().update({ google_dirty: true }).eq('fisio_id', f).gte('date', hoy).in('status', ['agendada', 'confirmada']));
    },
  };
}

async function sincronizar(t: any, cfg: any) {
  const now = new Date().toISOString(), T = () => db.from('google_tokens');
  const lock = must(await T().update({ lock_until: new Date(Date.now() + 90000).toISOString() }).eq('fisio_id', t.fisio_id).or(`lock_until.is.null,lock_until.lt.${now}`).select('*'));
  if (!lock.length) return { ocupado: true };
  t = lock[0];
  try {
    const { completa } = await syncFisio(t, makeStore(), google(await acceso(t, cfg)));
    must(await T().update({ last_sync: now, ...(completa ? { last_full: now } : {}), last_error: null, lock_until: null }).eq('fisio_id', t.fisio_id));
    return { ok: true };
  } catch (e) {
    const rec = e instanceof Reconectar;
    console.error('google-sync', t.fisio_id, String(e));
    await T().update({ last_error: String(e).slice(0, 200), lock_until: null, ...(rec ? { needs_reconnect: true } : {}) }).eq('fisio_id', t.fisio_id);
    return { error: rec ? 'reconectar' : 'fallo' };
  }
}
const todos = async (cfg: any) => {
  const ts = must(await db.from('google_tokens').select('*').not('refresh_token', 'is', null).eq('needs_reconnect', false));
  return Promise.all(ts.map((t: any) => sincronizar(t, cfg)));
};

// Citas con hora del calendario personal, de hoy a 90 días, que aún no se han traído
async function personales(g: any) {
  const items: any[] = [];
  let page = '';
  do {
    const r = await g('GET', '/calendars/primary/events?' + new URLSearchParams({ singleEvents: 'true', orderBy: 'startTime', maxResults: '250', timeMin: new Date().toISOString(), timeMax: new Date(Date.now() + 90 * 864e5).toISOString(), ...(page ? { pageToken: page } : {}) }));
    if (!r.ok) throw new Error('Google ' + r.status);
    items.push(...(r.data.items || [])); page = r.data.nextPageToken || '';
  } while (page && items.length < 750);
  const ya = await traidos();
  return items.filter((e) => e.start?.dateTime && e.end?.dateTime && e.status !== 'cancelled' && !ya.has(e.id));
}
const traidos = async () => new Set(must(await db.from('appointments').select('google_source_id').not('google_source_id', 'is', null).gte('created_at', new Date(Date.now() - 200 * 864e5).toISOString()).order('created_at', { ascending: false })).map((r: any) => r.google_source_id));

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const cfg = await config();
    if (body.action === 'cron') {
      if (!cfg.cron_secret || req.headers.get('x-cron-secret') !== cfg.cron_secret) return json(401, { error: 'No autorizado' });
      return json(200, { n: (await todos(cfg)).length });
    }
    const { data: { user } } = await db.auth.getUser((req.headers.get('Authorization') || '').replace('Bearer ', ''));
    if (!user) return json(401, { error: 'No autenticado' });
    const prof = must(await db.from('profiles').select('role').eq('id', user.id).maybeSingle());
    if (!['fisio', 'admin'].includes(prof?.role)) return json(403, { error: 'Solo el equipo' });

    if (body.action === 'start') {
      if (!cfg.google_client_id || !cfg.google_client_secret) return json(500, { error: 'Faltan las credenciales de Google' });
      const nonce = crypto.randomUUID() + crypto.randomUUID();
      await db.from('google_oauth_states').delete().lt('expires_at', new Date().toISOString());
      must(await db.from('google_oauth_states').insert({ nonce, fisio_id: user.id, origin: ORIGINS.includes(body.origin) ? body.origin : ORIGINS[0] }));
      return json(200, { url: 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: cfg.google_client_id, redirect_uri: CALLBACK, response_type: 'code', scope: SCOPES, access_type: 'offline', prompt: 'consent', state: nonce }) });
    }
    if (body.action === 'sync') return json(200, { results: await todos(cfg) });

    const t = must(await db.from('google_tokens').select('*').eq('fisio_id', user.id).maybeSingle());
    if (body.action === 'disconnect') {
      if (t?.refresh_token) await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: t.refresh_token }) }).catch(() => {});
      must(await db.from('google_tokens').update({ access_token: null, refresh_token: null, expiry: null, needs_reconnect: false }).eq('fisio_id', user.id));
      return json(200, { connected: false });
    }
    if (['day', 'import_list', 'import'].includes(body.action)) {
      if (!t?.refresh_token) return json(200, { connected: false });
      if (t.needs_reconnect) return json(200, { connected: false, needsReconnect: true });
    }
    if (body.action === 'import_list' || body.action === 'import') {
      const evs = await personales(google(await acceso(t, cfg)));
      const ps = must(await db.from('patients').select('id,name,email'));
      const filas = evs.map((e) => ({ e, p: sugerir(e, ps), d: deEvento(e) }));
      if (body.action === 'import_list') return json(200, { connected: true, events: filas.map(({ e, p, d }) => ({ id: e.id, summary: e.summary || '(Sin título)', patient: p?.name || null, date: d.date, time: d.time, duration_min: d.duration_min })) });
      const ids = new Set(Array.isArray(body.ids) ? body.ids : []);
      const nuevas = filas.filter((x) => ids.has(x.e.id)).map(({ e, p, d }) => ({ fisio_id: user.id, ...d, status: 'agendada', patient_id: p?.id || null, patient_name: p?.name || String(e.summary || 'Cita sin nombre').slice(0, 120), google_source_id: e.id, google_dirty: true }));
      const hechas = nuevas.length ? must(await db.from('appointments').upsert(nuevas, { onConflict: 'google_source_id', ignoreDuplicates: true }).select('id')) : [];
      return json(200, { connected: true, imported: hechas.length });
    }
    if (body.action === 'day') {
      if (!/^\d{4}-\d\d-\d\d$/.test(body.date || '')) return json(400, { error: 'Fecha inválida' });
      try {
        const r = await google(await acceso(t, cfg))('GET', '/calendars/primary/events?' + new URLSearchParams({ singleEvents: 'true', orderBy: 'startTime', maxResults: '50', timeMin: `${body.date}T00:00:00-04:00`, timeMax: `${body.date}T23:59:59-04:00` }));
        const ya = await traidos();
        const events = (r.ok ? r.data.items || [] : []).filter((e: any) => !ya.has(e.id)).map((e: any) => ({ id: e.id, summary: e.summary || '(Sin título)',
          time: e.start?.dateTime ? new Date(e.start.dateTime).toLocaleTimeString('en-GB', { timeZone: 'America/Caracas', hour: '2-digit', minute: '2-digit' }) : '' }));
        return json(200, { connected: true, email: t.email, lastSync: t.last_sync, problem: !!t.last_error, events });
      } catch (e) {
        if (!(e instanceof Reconectar)) throw e;
        await db.from('google_tokens').update({ needs_reconnect: true }).eq('fisio_id', user.id);
        return json(200, { connected: false, needsReconnect: true });
      }
    }
    return json(400, { error: 'Acción desconocida' });
  } catch (e) {
    console.error('google-sync', String(e));
    return json(500, { error: 'No se pudo completar la operación' });
  }
});
