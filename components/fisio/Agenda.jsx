'use client';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { hoy } from '@/lib/fecha';
import Icon from '@/components/Icon';
import Cupo from '@/components/fisio/Cupo';
import { CUPO, TURNOS, aMin, aHora, hora12, lunesDe, masDias, diaTexto, ocupa, pico, porTurno, ESTADOS } from '@/lib/agenda';

export default function Agenda({ me, team, patients, version, onCita, onNueva, onTraer, google }) {
  const [dia, setDia] = useState(hoy());
  const [fis, setFis] = useState('');
  const [citas, setCitas] = useState(null);
  const [err, setErr] = useState(false);
  const [vez, setVez] = useState(0);
  const semana = useRef('');
  const lunes = lunesDe(dia);

  useEffect(() => {
    let vivo = true;
    if (semana.current !== lunes) { setCitas(null); semana.current = lunes; }
    supabase.from('appointments').select('*').gte('date', lunes).lte('date', masDias(lunes, 6)).order('time')
      .then(({ data, error }) => { if (vivo) { setErr(!!error); if (!error) setCitas(data || []); } });
    return () => { vivo = false; };
  }, [lunes, version, vez]);

  const delDia = (citas || []).filter(c => c.date === dia && c.status !== 'cancelada' && (!fis || c.fisio_id === fis));
  const quien = fis || me;
  const unidad = (citas || []).filter(c => c.date === dia); // el cupo cuenta a todo el equipo, aunque se filtre por fisio
  const turnos = porTurno(delDia);
  const filas = [...new Set([...TURNOS, ...turnos.keys()])].sort((a, b) => a - b);
  const hayCupo = m => pico(unidad, m) < CUPO;

  return (
    <div className="stack entra">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 style={{ fontSize: 28, marginRight: 'auto' }}>Agenda</h1>
        <button className="btn-ol" onClick={() => onNueva({ date: dia, time: TURNOS.filter(hayCupo).map(aHora)[0] || '08:30', fisio_id: quien })}><Icon n="plus" size={18} />Cita</button>
      </div>
      <button className="btn-ol" onClick={onTraer}><Icon n="cal" size={18} />Traer de Google</button>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
          <button className="ib" aria-label="Semana anterior" onClick={() => setDia(masDias(dia, -7))}><Icon n="back" /></button>
          <button onClick={() => setDia(hoy())} style={{ background: 'none', border: 0, color: 'var(--ink)', fontWeight: 700, fontSize: 15, minHeight: 44 }}>{dia === hoy() ? 'Hoy, ' : ''}{diaTexto(dia)}</button>
          <button className="ib" aria-label="Semana siguiente" onClick={() => setDia(masDias(dia, 7))}><Icon n="next" /></button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,minmax(0,1fr))', gap: 6 }}>
          {[0, 1, 2, 3, 4, 5].map(i => {
            const d = masDias(lunes, i), n = (citas || []).filter(c => c.date === d && ocupa(c) && (!fis || c.fisio_id === fis)).length;
            return <button key={d} className="chip" aria-pressed={d === dia} onClick={() => setDia(d)} style={{ padding: 0, minHeight: 66, fontSize: 13, fontWeight: 500 }}>
              {diaTexto(d, { weekday: 'short' }).replace('.', '')}<b style={{ display: 'block', fontSize: 20, lineHeight: 1.1 }}>{+d.slice(8)}</b><span style={{ fontSize: 12 }}>{n || '·'}</span></button>;
          })}
        </div>
      </div>
      <div className="scrollx">
        {[['', 'Todos'], ...Object.entries(team).map(([id, n]) => [id, n.trim().split(' ')[0]])].map(([id, n]) => <button key={id} className="chip" aria-pressed={fis === id} onClick={() => setFis(id)}>{n}</button>)}
      </div>
      {err ? <div className="card"><p style={{ marginBottom: 10 }}>No se pudo cargar la agenda. Revisa tu conexión.</p><button className="btn" onClick={() => setVez(v => v + 1)}>Reintentar</button></div>
        : !citas ? <p className="mut">Cargando agenda…</p> : (
        <div>{filas.map(m => {
          const n = pico(unidad, m), q = CUPO - n;
          return (
            <div key={m} style={{ borderTop: '1px solid var(--ln)', padding: '10px 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}><b>{hora12(aHora(m))}</b><Cupo n={n} /></div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {(turnos.get(m) || []).map(c => (
                  <button key={c.id} onClick={() => onCita(c)} style={{ background: c.fisio_id === me ? 'var(--azul)' : 'var(--arena)', color: 'var(--negro)', border: 0, textAlign: 'left', padding: '7px 12px', minHeight: 50 }}>
                    <b style={{ display: 'block', fontSize: 16, lineHeight: 1.25 }}>{patients.find(p => p.id === c.patient_id)?.name || c.patient_name}</b>
                    <span className="xs">{aMin(c.time) !== m ? `${hora12(c.time)} · ` : ''}{(team[c.fisio_id] || 'Fisio').trim().split(' ')[0]} · {c.duration_min} min · {ESTADOS[c.status]}</span>
                  </button>
                ))}
                {q > 0 && <button onClick={() => onNueva({ date: dia, time: aHora(m), fisio_id: quien })} style={{ background: 'none', border: '1px dashed var(--ls)', color: 'var(--mut)', minHeight: 44, fontSize: 14 }}>Agendar, {q === 1 ? 'queda 1 cupo' : `quedan ${q} cupos`}</button>}
              </div>
            </div>
          );
        })}</div>
      )}
      {google(dia)}
    </div>
  );
}
