// Sincronización Momentum ↔ calendario "Momentum" de cada fisio.
// Sin dependencias: recibe `store` (base de datos) y `g` (Google), para poder probarla aparte.
const TZ = 'America/Caracas';
const abierta = (s) => s === 'agendada' || s === 'confirmada';
const partes = (iso) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
export const diaHoy = (ms) => { const p = partes(ms); return `${p.year}-${p.month}-${p.day}`; };
const hm = (t) => String(t).slice(0, 5);
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const limpio = (s) => String(s || '').replace(/^[✓✗]\s*/, '').trim();

export function aEvento(a) {
  const ini = new Date(`${a.date}T${hm(a.time)}:00-04:00`);
  // Solo nombre, hora y estado: ningún dato clínico sale a Google
  return {
    summary: (a.status === 'confirmada' ? '✓ ' : a.status === 'no_asistio' ? '✗ ' : '') + a.patient_name,
    start: { dateTime: ini.toISOString(), timeZone: TZ },
    end: { dateTime: new Date(ini.getTime() + a.duration_min * 60000).toISOString(), timeZone: TZ },
    status: 'confirmed',
    extendedProperties: { private: { momentum_id: a.id } },
  };
}
export function deEvento(ev) {
  const p = partes(ev.start.dateTime);
  const min = Math.round((new Date(ev.end.dateTime).getTime() - new Date(ev.start.dateTime).getTime()) / 60000);
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, duration_min: Math.max(5, Math.min(1440, min)) };
}

async function traer(ev, f, store) {
  let a = await store.byEvent(f, ev.id);
  if (ev.status === 'cancelled') {
    if (!a) return;
    // borrado en Google; si en la app se cambió después, gana la app y se vuelve a crear
    if (a.google_dirty && a.changed_at && ev.updated && new Date(a.changed_at) > new Date(ev.updated)) return store.save(a, { google_event_id: null, google_etag: null });
    return store.save(a, { google_event_id: null, google_etag: null, google_dirty: false, ...(abierta(a.status) ? { status: 'cancelada' } : {}) });
  }
  if (!ev.start?.dateTime || !ev.end?.dateTime) return; // eventos de todo el día no son citas
  if (!a) {
    const mid = ev.extendedProperties?.private?.momentum_id;
    const m = mid ? await store.byId(mid) : null;
    if (m && m.fisio_id === f && !m.google_event_id) {
      if (m.google_dirty) return store.save(m, { google_event_id: ev.id, google_etag: ev.etag });
      a = { ...m, google_event_id: ev.id, google_etag: null };
    }
  }
  if (a && a.google_etag === ev.etag) return;
  if (a && a.google_dirty && new Date(a.changed_at) >= new Date(ev.updated)) return store.save(a, { google_etag: ev.etag }); // la app cambió después: se sube abajo
  const d = deEvento(ev), nombre = limpio(ev.summary) || 'Cita sin nombre';
  if (a) {
    const base = { google_event_id: ev.id, google_etag: ev.etag, google_dirty: false };
    if (a.status === 'completada' || a.status === 'no_asistio') return store.save(a, base);
    const movida = d.date !== a.date || d.time !== hm(a.time);
    // cambiar el título no desliga la ficha, salvo que sea el nombre de otro paciente
    const distinto = nombre !== String(a.patient_name || '').trim();
    const pt = distinto ? await paciente(ev, nombre, store) : null;
    const otro = distinto && (pt || !a.patient_id);
    const status = a.status === 'cancelada' || movida ? 'agendada' : a.status;
    // si la cita movida vuelve a "por confirmar", hay que quitar el ✓ del título en Google
    return store.save(a, { ...base, ...d, status, google_dirty: status !== a.status,
      ...(otro ? { patient_name: nombre, patient_id: pt?.id || null } : {}) });
  }
  const pt = await paciente(ev, nombre, store);
  await store.insert({ fisio_id: f, ...d, status: 'agendada', patient_name: pt?.name || nombre, patient_id: pt?.id || null, google_event_id: ev.id, google_etag: ev.etag, google_dirty: false });
}

async function paciente(ev, nombre, store) {
  const ps = await store.patients();
  const correos = (ev.attendees || []).map((x) => norm(x.email));
  const c = ps.filter((p) => p.email && correos.includes(norm(p.email)));
  if (c.length === 1) return c[0];
  const n = ps.filter((p) => norm(p.name) === norm(nombre));
  return n.length === 1 ? n[0] : null; // dos pacientes con el mismo nombre: no se adivina
}

export async function syncFisio(tok, store, g, ahora = Date.now()) {
  const f = tok.fisio_id, hoy = diaHoy(ahora);
  let cal = tok.calendar_id;
  const nuevoCal = async () => {
    const r = await g('POST', '/calendars', { summary: 'Momentum', timeZone: TZ });
    if (!r.ok) throw new Error('No se pudo crear el calendario Momentum: ' + r.status);
    cal = r.data.id;
    await store.resetCalendar(f, cal, hoy);
  };
  if (!cal) await nuevoCal();
  const ev = (id = '', q = '') => `/calendars/${encodeURIComponent(cal)}/events${id ? '/' + encodeURIComponent(id) : ''}${q}`;

  // 1. Citas que ya no son de este fisio
  for (const d of await store.deletes(f)) {
    const r = await g('DELETE', ev(d.event_id));
    if (r.ok || r.status === 404 || r.status === 410) await store.deleteDone(d.id); else throw new Error('Google ' + r.status);
  }

  // 2. Traer cambios de Google
  const completa = !tok.last_full || !tok.last_sync || ahora - new Date(tok.last_full).getTime() > 6 * 3600e3;
  const items = [];
  let page = '';
  do {
    const p = new URLSearchParams({ singleEvents: 'true', showDeleted: 'true', maxResults: '250', timeMin: `${hoy}T00:00:00-04:00`, timeMax: new Date(ahora + 120 * 864e5).toISOString() });
    if (!completa) p.set('updatedMin', new Date(new Date(tok.last_sync).getTime() - 5 * 60000).toISOString());
    if (page) p.set('pageToken', page);
    const r = await g('GET', ev('', '?' + p));
    if (r.status === 404) { await nuevoCal(); items.length = 0; break; } // borró el calendario: se rehace, no se cancela nada
    if (!r.ok) throw new Error('Google ' + r.status);
    items.push(...(r.data.items || [])); page = r.data.nextPageToken || '';
  } while (page);
  for (const e of items) await traer(e, f, store);
  if (completa) {
    // citas cuyo evento salió de la ventana (movido muy lejos o al pasado)
    const vistos = new Set(items.map((e) => e.id));
    for (const a of await store.linked(f, hoy)) {
      if (vistos.has(a.google_event_id)) continue;
      const r = await g('GET', ev(a.google_event_id));
      if (r.ok) await traer(r.data, f, store);
      else if (r.status === 404 || r.status === 410) await store.save(a, { google_event_id: null, google_etag: null, google_dirty: true });
    }
  }

  // 3. Subir cambios de la app
  for (const a of await store.dirty(f, hoy)) {
    if (a.status === 'cancelada') {
      if (a.google_event_id) {
        const r = await g('DELETE', ev(a.google_event_id));
        if (!r.ok && r.status !== 404 && r.status !== 410) throw new Error('Google ' + r.status);
      }
      await store.pushed(a, { google_event_id: null, google_etag: null });
      continue;
    }
    const body = aEvento(a);
    let r;
    if (a.google_event_id) {
      r = await g('PATCH', ev(a.google_event_id), body, a.google_etag);
      if (r.status === 412) continue; // cambió en Google mientras tanto: se resuelve en la próxima vuelta
    }
    if (!a.google_event_id || r.status === 404 || r.status === 410) {
      const id = a.id.replace(/-/g, ''); // id fijo: reintentar nunca duplica
      r = await g('POST', ev(), { id, ...body });
      if (r.status === 409) r = await g('PATCH', ev(id), body);
    }
    if (!r.ok) throw new Error('Google ' + r.status);
    await store.pushed(a, { google_event_id: r.data.id, google_etag: r.data.etag });
  }
  return { completa };
}

// Para importar: propone la ficha solo si hay una única coincidencia clara.
export function sugerir(ev, ps) {
  const uno = (xs) => xs.length === 1 ? xs[0] : null;
  const correos = (ev.attendees || []).map((x) => norm(x.email)), s = norm(limpio(ev.summary));
  const pal = (x) => norm(x).split(/[^a-z0-9]+/).filter((w) => w.length > 2), ws = pal(s);
  return uno(ps.filter((p) => p.email && correos.includes(norm(p.email))))
    || uno(ps.filter((p) => norm(p.name) === s))
    || uno(ps.filter((p) => pal(p.name).length > 1 && pal(p.name).every((w) => ws.includes(w))))
    || (ws.length > 1 ? uno(ps.filter((p) => ws.every((w) => pal(p.name).includes(w)))) : null);
}
