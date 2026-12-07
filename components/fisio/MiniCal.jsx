'use client';
import { useState } from 'react';
import { hoy } from '@/lib/fecha';
import Icon from '@/components/Icon';
import { CUPO, TURNOS, diaTexto, lunesDe, masDias, ocupa } from '@/lib/agenda';

const ALTOS = [5, 8, 11, 14, 18];
export const gridDe = mes => { const i = lunesDe(mes + '-01'); return [i, masDias(i, 41)]; };

// Mes o semana. Las líneas de cada día crecen con la ocupación de la unidad.
export default function MiniCal({ dia, setDia, mes, setMes, citas, me, onNueva }) {
  const [semana, setSemana] = useState(false);
  const ini = semana ? lunesDe(dia) : gridDe(mes)[0];
  let dias = Array.from({ length: semana ? 7 : 42 }, (_, i) => masDias(ini, i));
  if (!semana && dias[35].slice(0, 7) !== mes) dias = dias.slice(0, 35);
  const mover = n => {
    if (semana) { const d = masDias(dia, n * 7); setDia(d); setMes(d.slice(0, 7)); return; }
    const [a, m] = mes.split('-').map(Number), t = a * 12 + m - 1 + n;
    setMes(`${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`);
  };
  const nom = diaTexto(mes + '-01', { month: 'long' }), a = Math.ceil(nom.length / 2) - 1;

  return (
    <section className="card" style={{ padding: '12px 10px' }}>
      <div style={{ display: 'flex', alignItems: 'center', paddingLeft: 8, marginBottom: 4 }}>
        <h1 style={{ fontSize: 26, marginRight: 'auto' }}><span style={{ fontWeight: 400 }}>{nom.slice(0, a)}</span><span style={{ fontWeight: 500 }}>{nom.slice(a, a + 2)}</span>{nom.slice(a + 2)}.</h1>
        <button className="ib" aria-label={semana ? 'Semana anterior' : 'Mes anterior'} onClick={() => mover(-1)}><Icon n="back" size={18} /></button>
        <button className="ib" aria-label={semana ? 'Semana siguiente' : 'Mes siguiente'} onClick={() => mover(1)}><Icon n="next" size={18} /></button>
        <button aria-label="Agendar cita" onClick={onNueva} style={{ background: 'var(--cta)', color: '#fff', border: 0, width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon n="plus" /></button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: 3, textAlign: 'center' }}>
        {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span key={i} className="mut xs">{d}</span>)}
        {dias.map(d => {
          const cs = citas.filter(c => c.date === d && ocupa(c)), on = d === dia, es = d === hoy(), fuera = !semana && d.slice(0, 7) !== mes;
          const n = cs.length ? Math.min(5, Math.ceil(cs.length / (CUPO * TURNOS.length) * 5)) : 0;
          const mias = cs.filter(c => c.fisio_id === me).length;
          let az = cs.length ? Math.round(n * mias / cs.length) : 0;
          if (mias && !az) az = 1;
          if (mias < cs.length && az === n && n > 1) az = n - 1;
          return (
            <button key={d} aria-pressed={on} aria-label={`${diaTexto(d)}, ${cs.length} citas`} onClick={() => { setDia(d); if (fuera) setMes(d.slice(0, 7)); }}
              style={{ background: on ? 'var(--azul)' : 'none', color: on ? 'var(--negro)' : fuera ? 'var(--ls)' : 'var(--ink)', border: 0, boxShadow: es && !on ? 'inset 0 0 0 1px var(--ac)' : 'none', height: 48, padding: '6px 0 5px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', fontSize: 16, lineHeight: 1, fontWeight: on || es ? 700 : 500 }}>
              {+d.slice(8)}
              <span style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 18 }}>{Array.from({ length: n }, (_, i) => <span key={i} style={{ width: 3, height: ALTOS[5 - n + i], background: on ? 'var(--negro)' : i < az ? 'var(--ac)' : 'var(--equipo)' }} />)}</span>
            </button>
          );
        })}
      </div>
      <div className="mut xs" style={{ display: 'flex', alignItems: 'center', gap: 12, paddingLeft: 8 }}>
        {[['var(--ac)', 'Tuyas'], ['var(--equipo)', 'Equipo']].map(([c, t]) => <span key={t} style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 3, height: 13, background: c }} />{t}</span>)}
        <button onClick={() => { if (!semana && dia.slice(0, 7) !== mes) setDia(mes + '-01'); setSemana(!semana); }} style={{ marginLeft: 'auto', background: 'none', border: 0, color: 'var(--ac)', fontWeight: 700, fontSize: 14, minHeight: 44, padding: '0 8px' }}>{semana ? 'Ver mes' : 'Ver semana'}</button>
      </div>
    </section>
  );
}
