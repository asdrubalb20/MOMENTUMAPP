import { createClient } from 'jsr:@supabase/supabase-js@2';

const TZ = 'America/Caracas';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (s: number, b: unknown) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const SB_URL = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const authHeader = req.headers.get('Authorization') || '';
    const caller = createClient(SB_URL, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: { user }, error: uerr } = await caller.auth.getUser();
    if (uerr || !user) return json(401, { error: 'No autenticado' });

    const admin = createClient(SB_URL, serviceKey);
    const { data: prof } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
    if (!prof || !['fisio', 'admin'].includes(prof.role)) return json(403, { error: 'Solo fisioterapeutas' });

    const { data: row } = await admin.from('google_tokens').select('*').eq('fisio_id', user.id).maybeSingle();
    if (!row) return json(200, { connected: false });

    let accessToken = row.access_token;
    if (!row.expiry || new Date(row.expiry).getTime() < Date.now() + 60000) {
      const { data: cfg } = await admin.from('app_config').select('key,value').in('key', ['google_client_id','google_client_secret']);
      const cfgMap: Record<string,string> = {}; for (const r of (cfg||[])) cfgMap[r.key] = r.value;
      const clientId = cfgMap.google_client_id || Deno.env.get('GOOGLE_CLIENT_ID');
      const clientSecret = cfgMap.google_client_secret || Deno.env.get('GOOGLE_CLIENT_SECRET');
      if (!row.refresh_token || !clientId || !clientSecret) return json(200, { connected: false, needsReconnect: true });
      const rb = new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: row.refresh_token, grant_type: 'refresh_token' });
      const rr = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: rb });
      const rt = await rr.json();
      if (!rr.ok || !rt.access_token) return json(200, { connected: false, needsReconnect: true });
      accessToken = rt.access_token;
      await admin.from('google_tokens').update({ access_token: accessToken, expiry: new Date(Date.now() + (rt.expires_in || 3600) * 1000).toISOString() }).eq('fisio_id', user.id);
    }

    const { timeMin, timeMax } = await req.json().catch(() => ({}));
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const tMin = timeMin || `${day}T00:00:00-04:00`;
    const tMax = timeMax || `${day}T23:59:59-04:00`;

    const calUrl = 'https://www.googleapis.com/calendar/v3/calendars/primary/events?' + new URLSearchParams({ timeMin: tMin, timeMax: tMax, singleEvents: 'true', orderBy: 'startTime', maxResults: '50' });
    const cr = await fetch(calUrl, { headers: { Authorization: 'Bearer ' + accessToken } });
    const cal = await cr.json();
    if (!cr.ok) return json(200, { connected: false, needsReconnect: true, error: (cal.error?.message || '').slice(0,120) });

    const items = cal.items || [];
    const emails = new Set<string>();
    for (const ev of items) for (const at of (ev.attendees || [])) if (at.email) emails.add(String(at.email).toLowerCase());
    const byEmail: Record<string, { id: string; name: string }> = {};
    if (emails.size) {
      const { data: pts } = await admin.from('patients').select('id,name,email').in('email', [...emails]);
      for (const p of (pts || [])) if (p.email) byEmail[String(p.email).toLowerCase()] = { id: p.id, name: p.name };
    }

    const events = items.map((ev: any) => {
      const evEmails = (ev.attendees || []).map((a: any) => String(a.email || '').toLowerCase()).filter(Boolean);
      let matched = null;
      for (const e of evEmails) if (byEmail[e]) { matched = byEmail[e]; break; }
      const time = ev.start?.dateTime ? new Date(ev.start.dateTime).toLocaleTimeString('es', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }) : 'Todo el día';
      return { id: ev.id, summary: ev.summary || '(Sin título)', time, patient: matched, guests: evEmails };
    });

    return json(200, { connected: true, email: row.email, events });
  } catch (e) {
    return json(500, { error: String(e) });
  }
});
