'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { hoy, TZ } from '@/lib/fecha';
import Icon from '@/components/Icon';
import Cupo from '@/components/fisio/Cupo';
import MiniCal, { gridDe } from '@/components/fisio/MiniCal';
import { CUPO, TURNOS, abierta, aHora, aMin, diasEntre, diaTexto, hora12, lunesDe, masDias, ocupa, pico, porTurno, waLink, ESTADOS, COLOR_ESTADO } from '@/lib/agenda';

const minAhora = () => aMin(new Date().toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }));
const falta = c => {
  const d = aMin(c.time) - minAhora();
  if (d > 90) return `A las ${hora12(c.time)}`;
  if (d > 0) return `En ${d} ${d === 1 ? 'minuto' : 'minutos'} · ${hora12(c.time)}`;
  return `${-d < c.duration_min ? 'Ahora' : 'Falta registrar'} · ${hora12(c.time)}`;
};

export default function Hoy({ me, team, version, citas, error, onRetry, patients, stats, seguimiento, dolor, onSesion, onFicha, onCita, onNueva, onEvaluar, onFiltro }) {
  const [dia, setDia] = useState(hoy());
  const [mes, setMes] = useState(hoy().slice(0, 7));
  const [rango, setRango] = useState([]);
  const [sem, setSem] = useState(null);
  const [casa, setCasa] = useState({});
  const [g, setG] = useState([]);
  const pac = c => patients.find(p => p.id === c.patient_id);
  const esHoy = dia === hoy();

  // citas de toda la unidad en el mes visible
  useEffect(() => {
    let vivo = true;
    const [a, b] = gridDe(mes);
    supabase.from('appointments').select('*').gte('date', a).lte('date', b).order('date').order('time')
      .then(({ data }) => { if (vivo && data) setRango(data); });
    return () => { vivo = false; };
  }, [mes, version]);

  // mis citas de esta semana y la anterior
  useEffect(() => {
    let vivo = true;
    const l = lunesDe(hoy());
    supabase.from('appointments').select('date,status').eq('fisio_id', me).gte('date', masDias(l, -7)).lte('date', masDias(l, 6))
      .then(({ data }) => {
        if (!vivo || !data) return;
        const n = d => data.filter(c => c.date === d && ocupa(c)).length;
        setSem({ dias: [0, 1, 2, 3, 4, 5].map(i => n(masDias(l, i))), antes: data.filter(c => c.date < l && ocupa(c)).length });
      });
    return () => { vivo = false; };
  }, [version, me]);

  // eventos personales de Google: solo los ve su dueño
  useEffect(() => {
    let vivo = true;
    setG([]);
    supabase.functions.invoke('google-sync', { body: { action: 'day', date: dia } })
      .then(({ data }) => { if (vivo) setG((data?.events || []).filter(e => e.time)); });
    return () => { vivo = false; };
  }, [dia]);

  // mis próximos pacientes: todos los que entran a la misma hora
  const prox = (citas || []).filter(abierta), sig = prox.filter(c => c.time === prox[0].time);
  const ids = sig.map(c => c.patient_id).filter(Boolean).join();
  useEffect(() => {
    if (!ids) return;
    let vivo = true;
    supabase.from('completion_logs').select('patient_id,date').in('patient_id', ids.split(',')).gte('date', masDias(hoy(), -6))
      .then(({ data }) => { if (vivo && data) setCasa(Object.fromEntries(ids.split(',').map(i => [i, new Set(data.filter(x => x.patient_id === i).map(x => x.date)).size]))); });
    return () => { vivo = false; };
  }, [ids]);

  const delDia = rango.filter(c => c.date === dia && c.status !== 'cancelada'), activas = delDia.filter(ocupa);
  const turnos = [...porTurno(delDia)];
  const laborable = diasEntre(lunesDe(dia), dia) < 5; // la clínica abre de lunes a viernes
  const huecos = laborable ? TURNOS.filter(m => pico(delDia, m) < CUPO && (!esHoy || m > minAhora())) : [];
  const cupos = huecos.reduce((n, m) => n + CUPO - pico(delDia, m), 0);
  const total = sem ? sem.dias.reduce((a, b) => a + b, 0) : 0, max = sem ? Math.max(1, ...sem.dias) : 1;
  const dato = p => {
    const t = stats[p.id] || {}, n = t.n || 0;
    return [n ? `Sesión ${n + 1}${p.plan_sessions ? ` de ${p.plan_sessions}` : ''}` : 'Primera sesión', t.pain != null && (t.pain0 > t.pain ? `dolor de ${t.pain0} a ${t.pain}` : `dolor ${t.pain}`),
      casa[p.id] > 0 && `ejercicios ${casa[p.id]} ${casa[p.id] === 1 ? 'día' : 'días'} esta semana`].filter(Boolean).join(', ') + '.';
  };
  const negro = { background: 'var(--negro)', color: '#fff', border: 0, fontSize: 16, fontWeight: 700, minHeight: 48, padding: '0 16px' };

  return (
    <div className="stack entra">
      <MiniCal dia={dia} setDia={setDia} mes={mes} setMes={setMes} citas={rango} me={me} onNueva={() => onNueva({ date: dia, time: huecos[0] ? aHora(huecos[0]) : '', fisio_id: me })} />

      {error ? <div className="card"><p style={{ marginBottom: 10 }}>No se pudo cargar tu agenda. Revisa tu conexión.</p><button className="btn" onClick={onRetry}>Reintentar</button></div>
        : esHoy && sig.length > 0 && (
        <section className="panel" style={{ gap: 12 }}>
          <div><span className="sm" style={{ fontWeight: 700 }}>{falta(sig[0])}</span>{sig.length > 1 && <p style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.15 }}>{sig.length} pacientes contigo</p>}</div>
          {sig.map((c, i) => {
            const p = pac(c), solo = sig.length === 1;
            return (
              <div key={c.id} style={solo ? {} : { borderTop: '1px solid rgba(38,39,39,.35)', paddingTop: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
                <button onClick={() => p ? onFicha(p) : onCita(c)} style={{ flex: 1, minWidth: 0, background: 'none', border: 0, color: 'inherit', textAlign: 'left', width: solo ? '100%' : undefined }}>
                  <b style={{ display: 'block', fontSize: solo ? 26 : 18, lineHeight: 1.15 }}>{p?.name || c.patient_name}</b>
                  <span style={{ fontWeight: 500, fontSize: solo ? 15 : 14 }}>{p ? p.diagnosis : 'Todavía no tiene ficha'}</span>
                  {p && <span className="sm" style={{ display: 'block', marginTop: solo ? 6 : 0 }}>{dato(p)}</span>}
                </button>
                {solo ? <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  {p && <button style={{ ...negro, flex: 1, fontSize: 17 }} onClick={() => onSesion(p, c)}>Iniciar sesión</button>}
                  <button style={{ ...negro, flex: p ? 'none' : 1, background: 'none', color: 'var(--negro)', border: '1px solid var(--negro)' }} onClick={() => p ? onFicha(p) : onCita(c)}>{p ? 'Ver ficha' : 'Ver cita'}</button>
                </div> : <button style={negro} aria-label={`Iniciar sesión de ${p?.name || c.patient_name}`} onClick={() => p ? onSesion(p, c) : onCita(c)}>{p ? 'Iniciar' : 'Ver cita'}</button>}
              </div>
            );
          })}
        </section>
      )}

      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', borderTop: '1px solid var(--ln)', borderBottom: '1px solid var(--ln)' }}>
        {[[activas.length, activas.length === 1 ? 'paciente' : 'pacientes'], [activas.filter(c => c.status !== 'agendada').length, 'confirmados'], [cupos, cupos === 1 ? 'cupo libre' : 'cupos libres']].map(([v, t], i) => (
          <div key={i} style={{ padding: '12px 0 12px 12px', borderLeft: i ? '1px solid var(--ln)' : 0 }}><span style={{ display: 'block', fontSize: 34, fontWeight: 300, lineHeight: 1 }}>{v}</span><span className="mut sm">{t}</span></div>
        ))}
      </section>

      <section>
        <h2 className="st" style={{ marginBottom: 6 }}>/ {esHoy ? 'hoy' : diaTexto(dia, { weekday: 'long' })}, <b>{diaTexto(dia, { day: 'numeric', month: 'long' })}.</b></h2>
        {turnos.map(([m, cs]) => (
          <div key={m} style={{ borderBottom: '1px solid var(--ln)', padding: '10px 0 6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><b>{hora12(aHora(m))}</b><Cupo n={pico(delDia, m)} /></div>
            {cs.map(c => (
              <button key={c.id} onClick={() => onCita(c)} style={{ width: '100%', background: 'none', border: 0, color: 'var(--ink)', display: 'flex', alignItems: 'center', gap: 10, minHeight: 48, textAlign: 'left' }}>
                <span style={{ width: 4, height: 34, background: c.fisio_id === me ? 'var(--ac)' : 'var(--equipo)', flexShrink: 0 }} />
                <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block', fontSize: 16, lineHeight: 1.2 }}>{pac(c)?.name || c.patient_name}</b><span className="mut xs">{aMin(c.time) !== m ? `${hora12(c.time)} · ` : ''}{c.fisio_id === me ? 'Contigo' : (team[c.fisio_id] || 'Equipo').trim().split(' ')[0]}</span></span>
                <span className="xs" style={{ fontWeight: 700, color: COLOR_ESTADO[c.status] }}>{ESTADOS[c.status]}</span>
              </button>
            ))}
          </div>
        ))}
        {!delDia.length && <p style={{ padding: '6px 0' }}>{huecos.length ? 'No hay pacientes agendados. Estas horas tienen cupo:' : 'No hay pacientes agendados.'}</p>}
        {huecos.length > 0 && (
          <div style={{ marginTop: 12 }}>
            {delDia.length > 0 && <p className="mut sm" style={{ marginBottom: 8 }}>Todavía hay cupo a estas horas:</p>}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{huecos.map(m => <button key={m} onClick={() => onNueva({ date: dia, time: aHora(m), fisio_id: me })} style={{ background: 'none', border: '1px dashed var(--ls)', color: 'var(--ink)', minHeight: 46, padding: '0 12px', fontSize: 15, fontWeight: 700 }}>{hora12(aHora(m))} <span className="mut xs" style={{ fontWeight: 400 }}>({CUPO - pico(delDia, m)})</span></button>)}</div>
          </div>
        )}
        {g.length > 0 && <div style={{ marginTop: 14 }}><span className="mut sm">En tu Google, solo lo ves tú</span>{g.map(e => <p key={e.id} style={{ padding: '4px 0' }}><b>{hora12(e.time)}</b> {e.summary}</p>)}</div>}
      </section>

      {seguimiento.length > 0 && (
        <section>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h2 className="st">/ dales <b>seguimiento.</b></h2><button onClick={() => onFiltro('evaluar')} style={{ background: 'none', border: 0, color: 'var(--ac)', fontWeight: 700, fontSize: 14, minHeight: 44 }}>Ver todos</button></div>
          {seguimiento.map(({ p, tipo, texto }) => {
            const wa = tipo === 'volver' && waLink(p.phone, `Hola ${p.name.trim().split(' ')[0]}, te escribimos de Momentum. ¿Cómo te has sentido? Queremos ayudarte a retomar tu recuperación. ¿Te agendamos esta semana?`);
            return (
              <div key={p.id} style={{ borderBottom: '1px solid var(--ln)', display: 'flex', alignItems: 'center', gap: 10, minHeight: 68, padding: '8px 0' }}>
                <button onClick={() => onFicha(p)} style={{ flex: 1, minWidth: 0, background: 'none', border: 0, color: 'var(--ink)', textAlign: 'left' }}><b style={{ display: 'block', fontSize: 16 }}>{p.name}</b><span className="mut sm">{texto}</span></button>
                {wa ? <a className="btn-ol" href={wa} target="_blank" rel="noreferrer"><Icon n="msg" size={18} />WhatsApp</a>
                  : tipo === 'ciclo' ? <button className="btn-ol" onClick={() => onEvaluar(p)}><Icon n="clip" size={18} />Reevaluar</button>
                  : <button className="btn-ol" onClick={() => onNueva({ date: hoy(), time: '', fisio_id: me, patient_id: p.id, patient_name: p.name })}><Icon n="cal" size={18} />Agendar</button>}
              </div>
            );
          })}
        </section>
      )}

      {sem && (
        <section className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
            <div><h2 className="st">/ tu <b>semana.</b></h2><span style={{ display: 'block', fontSize: 44, fontWeight: 300, lineHeight: 1.1 }}>{total}</span>
              <span className="mut sm">{total === 1 ? 'cita' : 'citas'}{sem.antes > 0 && total !== sem.antes ? `, ${Math.abs(total - sem.antes)} ${total > sem.antes ? 'más' : 'menos'} que la anterior` : ''}</span></div>
            <div role="img" aria-label={`Tus citas de lunes a sábado: ${sem.dias.join(', ')}`} style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
              {sem.dias.map((v, i) => <span key={i} className="mut xs" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}><span style={{ width: 16, height: Math.max(2, v / max * 62), background: v && v === max ? 'var(--ac)' : 'var(--ls)' }} />{'LMMJVS'[i]}</span>)}
            </div>
          </div>
          {dolor && <div style={{ borderTop: '1px solid var(--ln)', marginTop: 14, paddingTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}><span>Dolor promedio de los pacientes activos</span><b style={{ fontSize: 20, whiteSpace: 'nowrap' }}>{dolor[0]} → {dolor[1]}</b></div>}
        </section>
      )}
    </div>
  );
}
