'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { hoy } from '@/lib/fecha';
import { abierta, ocupa, hora12, masDias, diaTexto, ESTADOS, COLOR_ESTADO } from '@/lib/agenda';

export default function Hoy({ nombre, citas, error, onRetry, patients, stats, onSesion, onFicha, onCita, onAgendar, onFiltro, porEvaluar, sinVenir }) {
  const [casa, setCasa] = useState({});
  const visibles = (citas || []).filter(c => c.status !== 'cancelada');
  const sig = visibles.find(abierta);
  const pt = sig && patients.find(p => p.id === sig.patient_id);
  const hechas = visibles.filter(c => c.status === 'completada').length;
  const total = visibles.filter(ocupa).length;

  // días de la última semana en que hizo ejercicios en casa
  useEffect(() => {
    if (!pt) return;
    let vivo = true;
    supabase.from('completion_logs').select('date').eq('patient_id', pt.id).gte('date', masDias(hoy(), -6))
      .then(({ data }) => { if (vivo && data) setCasa({ [pt.id]: new Set(data.map(x => x.date)).size }); });
    return () => { vivo = false; };
  }, [pt?.id]);

  const st = pt ? stats[pt.id] || {} : {};
  const n = st.n || 0;
  return (
    <div className="stack entra">
      <div>
        <p className="mut">{diaTexto(hoy()).replace(/^./, c => c.toUpperCase())}</p>
        <h1 style={{ fontSize: 32 }}>Hola{nombre ? `, ${nombre.trim().split(' ')[0]}` : ''}.</h1>
      </div>

      {error ? (
        <div className="card"><p style={{ marginBottom: 10 }}>No se pudo cargar tu agenda. Revisa tu conexión.</p><button className="btn" onClick={onRetry}>Reintentar</button></div>
      ) : !citas ? <p className="mut">Cargando tu día…</p> : sig ? (
        <section className="panel">
          <div>
            <p className="xs" style={{ fontWeight: 700, letterSpacing: '.04em' }}>SIGUIENTE · {hora12(sig.time)}</p>
            <p style={{ fontSize: 26, lineHeight: 1.1, fontWeight: 700 }}>{pt?.name || sig.patient_name}</p>
            <p style={{ fontWeight: 500, marginTop: 4 }}>{pt ? pt.diagnosis : 'Todavía no tiene ficha'}</p>
          </div>
          {pt && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8, borderTop: '1px solid rgba(38,39,39,.35)', paddingTop: 12 }}>
              {[[n ? `${n + 1}${pt.plan_sessions ? ` de ${pt.plan_sessions}` : ''}` : 'Primera', 'sesión'],
                [st.pain == null ? '—' : `${st.pain}/10`, 'último dolor'],
                [casa[pt.id] == null ? '—' : `${casa[pt.id]} ${casa[pt.id] === 1 ? 'día' : 'días'}`, 'ejercicios, 7 días']].map(([v, l]) => (
                <div key={l}><b style={{ fontSize: 20 }}>{v}</b><br /><span className="xs">{l}</span></div>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            {pt && <button onClick={() => onSesion(pt, sig)} style={{ flex: 1, background: 'var(--negro)', color: '#fff', border: 0, fontSize: 17, fontWeight: 700, minHeight: 52 }}>Iniciar sesión</button>}
            <button onClick={() => pt ? onFicha(pt) : onCita(sig)} style={{ flex: pt ? 'none' : 1, background: 'none', color: 'var(--negro)', border: '1px solid var(--negro)', fontWeight: 700, fontSize: 15, minHeight: 52, padding: '0 16px' }}>{pt ? 'Ver ficha' : 'Ver cita'}</button>
          </div>
        </section>
      ) : (
        <section className="panel">
          <div>
            <p style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.15 }}>{total ? 'Terminaste por hoy.' : 'No tienes citas hoy.'}</p>
            <p style={{ marginTop: 4 }}>{total ? 'No quedan citas pendientes.' : 'Agenda a un paciente y aparecerá aquí.'}</p>
          </div>
          <button onClick={onAgendar} style={{ background: 'var(--negro)', color: '#fff', border: 0, fontSize: 17, fontWeight: 700, minHeight: 52 }}>Agendar cita</button>
        </section>
      )}

      {visibles.length > 0 && (
        <section>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
            <h2 className="st">/ tu <b>día.</b></h2><span className="mut sm">{hechas} de {total} atendidos</span>
          </div>
          <div className="bar" style={{ height: 6 }}><div style={{ width: `${total ? hechas / total * 100 : 0}%` }} /></div>
          {visibles.map(c => {
            const p = patients.find(x => x.id === c.patient_id);
            return (
              <button key={c.id} className="row" onClick={() => onCita(c)}>
                <span style={{ width: 70, fontWeight: 700 }}>{hora12(c.time)}</span>
                <span style={{ flex: 1, minWidth: 0 }}><b>{p?.name || c.patient_name}</b><span className="mut sm">{p?.diagnosis || 'Sin ficha'}</span></span>
                <span className="xs" style={{ fontWeight: 700, color: COLOR_ESTADO[c.status] }}>{ESTADOS[c.status]}</span>
              </button>
            );
          })}
        </section>
      )}

      <section>
        <h2 className="st" style={{ marginBottom: 10 }}>/ requiere <b>atención.</b></h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 10 }}>
          {[[porEvaluar, 'por evaluar', 'evaluar'], [sinVenir, 'sin venir hace más de 2 semanas', 'sinvenir']].map(([v, l, f]) => (
            <button key={f} className="card" onClick={() => onFiltro(f)} style={{ color: 'var(--ink)', textAlign: 'left' }}>
              <span style={{ fontSize: 30, fontWeight: 300, display: 'block', lineHeight: 1.1 }}>{v}</span><span className="sm">{l}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
