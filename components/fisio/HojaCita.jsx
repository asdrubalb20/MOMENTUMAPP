'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import Icon from '@/components/Icon';
import Cupo from '@/components/fisio/Cupo';
import { CUPO, abierta, aMin, pico, hora12, cuando, waLink, ESTADOS } from '@/lib/agenda';

// Crear, mover o cambiar el estado de una cita.
export default function HojaCita({ cita, patients, team, onClose, onSaved, onSesion, onFicha, showToast }) {
  const [f, setF] = useState({ duration_min: 60, notes: '', ...cita, time: String(cita.time || '').slice(0, 5) });
  const [editar, setEditar] = useState(!cita.id);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const pt = patients.find(p => p.id === f.patient_id);
  const set = o => setF(x => ({ ...x, ...o }));
  const qq = q.trim().toLowerCase();
  const hallados = qq ? patients.filter(p => p.name.toLowerCase().includes(qq)).slice(0, 5) : [];

  // cuántos pacientes hay ya a esa hora en la unidad
  const [dia, setDia] = useState([]);
  useEffect(() => {
    if (!editar || !f.date) return;
    let vivo = true;
    supabase.from('appointments').select('id,time,duration_min,status').eq('date', f.date).then(({ data }) => { if (vivo) setDia(data || []); });
    return () => { vivo = false; };
  }, [editar, f.date]);
  const ocupados = f.time ? pico(dia.filter(c => c.id !== cita.id), aMin(f.time), +f.duration_min) : null;

  async function enviar(datos, aviso) {
    if (busy) return;
    setBusy(true);
    const { error } = cita.id
      ? await supabase.from('appointments').update(datos).eq('id', cita.id)
      : await supabase.from('appointments').insert(datos);
    setBusy(false);
    if (error) return showToast(String(error.message).includes('CUPO_LLENO') ? `⚠️ Ya hay ${CUPO} pacientes a esa hora. Elige otra.`
      : String(error.message).includes('PACIENTE_REPETIDO') ? '⚠️ Ese paciente ya tiene una cita a esa hora.' : '⚠️ NO se guardó la cita. Revisa tu conexión.', 6000);
    showToast(aviso); onSaved(); onClose();
  }
  function guardar() {
    const nombre = pt?.name || f.patient_name?.trim();
    if (!nombre) return showToast('Elige un paciente');
    if (!f.date || !f.time) return showToast('Indica fecha y hora');
    const movida = cita.id && (f.date !== cita.date || f.time !== String(cita.time).slice(0, 5));
    enviar({ patient_id: pt?.id || null, patient_name: nombre, fisio_id: f.fisio_id, date: f.date, time: f.time, duration_min: +f.duration_min, notes: f.notes || null,
      ...(!cita.id || (movida && abierta(cita)) ? { status: 'agendada' } : {}) }, cita.id ? '✓ Cita actualizada' : '✓ Cita agendada');
  }
  const wa = pt && waLink(pt.phone, `Hola ${pt.name.trim().split(' ')[0]}, te escribimos de Momentum para recordarte tu cita ${cuando(cita.date)} a las ${hora12(cita.time || '00:00')}. ¿Nos confirmas tu asistencia?`);

  return (
    <div className="velo" onClick={e => e.target === e.currentTarget && onClose()}>
      <section className="hoja" role="dialog" aria-modal="true" aria-label="Cita">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: 22 }}>{!cita.id ? 'Nueva cita' : editar ? 'Editar cita' : pt?.name || cita.patient_name}</h2>
          <button className="ib" aria-label="Cerrar" onClick={onClose}><Icon n="x" /></button>
        </div>

        {!editar ? (<>
          <p className="mut">{cuando(cita.date).replace(/^./, c => c.toUpperCase())}, {hora12(cita.time)} · {cita.duration_min} min · {team[cita.fisio_id] || 'Fisio'}<br />{ESTADOS[cita.status]}</p>
          {cita.notes && <p>{cita.notes}</p>}
          {pt && abierta(cita) && <button className="cta" onClick={() => { onClose(); onSesion(pt, cita); }}>Iniciar sesión</button>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 8 }}>
            {pt && <button className="btn-ol" onClick={() => { onClose(); onFicha(pt); }}>Ver ficha</button>}
            {wa && abierta(cita) && <a className="btn-ol" href={wa} target="_blank" rel="noreferrer"><Icon n="msg" size={18} />WhatsApp</a>}
            {cita.status === 'agendada' && <button className="btn-ol" disabled={busy} onClick={() => enviar({ status: 'confirmada' }, '✓ Cita confirmada')}>Confirmar</button>}
            {cita.status !== 'completada' && <button className="btn-ol" onClick={() => setEditar(true)}>Mover o editar</button>}
            {abierta(cita) && <button className="btn-ol" disabled={busy} onClick={() => enviar({ status: 'no_asistio' }, 'Marcada: no asistió')}>No asistió</button>}
            {abierta(cita) && <button className="btn-ol" disabled={busy} style={{ color: 'var(--danger)', borderColor: 'var(--danger)' }} onClick={() => enviar({ status: 'cancelada' }, 'Cita cancelada')}>Cancelar cita</button>}
            {!abierta(cita) && cita.status !== 'completada' && <button className="btn-ol" disabled={busy} onClick={() => enviar({ status: 'agendada' }, '✓ Cita reactivada')}>Reactivar</button>}
          </div>
        </>) : (<>
          {pt || (f.patient_name && !q) ? (
            <div className="row" style={{ minHeight: 56 }}><b style={{ flex: 1 }}>{pt?.name || f.patient_name}</b><button className="btn-ol" onClick={() => set({ patient_id: null, patient_name: '' })}>Cambiar</button></div>
          ) : (<div>
            <input autoFocus aria-label="Buscar paciente" placeholder="¿Para quién? Escribe el nombre" value={q} onChange={e => setQ(e.target.value)} />
            {hallados.map(p => <button key={p.id} className="row" style={{ minHeight: 52 }} onClick={() => { set({ patient_id: p.id, patient_name: p.name }); setQ(''); }}><span><b>{p.name}</b><span className="mut sm">{p.diagnosis}</span></span></button>)}
            {qq.length > 2 && <button className="row" style={{ minHeight: 52 }} onClick={() => { set({ patient_id: null, patient_name: q.trim() }); setQ(''); }}><span>Agendar a “{q.trim()}” sin ficha</span></button>}
          </div>)}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 10 }}>
            <label className="sm">Fecha<input type="date" value={f.date} onChange={e => set({ date: e.target.value })} /></label>
            <label className="sm">Hora<input type="time" step="900" value={f.time} onChange={e => set({ time: e.target.value })} /></label>
            <label className="sm">Duración<select value={f.duration_min} onChange={e => set({ duration_min: e.target.value })}>{[30, 45, 60, 90, 120].map(n => <option key={n} value={n}>{n} min</option>)}</select></label>
            <label className="sm">Fisio<select value={f.fisio_id} onChange={e => set({ fisio_id: e.target.value })}>{Object.entries(team).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
          </div>
          {ocupados != null && <p className="sm" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>A esa hora en la unidad: <Cupo n={ocupados} /></p>}
          <input aria-label="Nota de la cita" placeholder="Nota (opcional)" value={f.notes || ''} onChange={e => set({ notes: e.target.value })} maxLength={200} />
          <button className="cta" disabled={busy} onClick={guardar}>{busy ? 'Guardando…' : cita.id ? 'Guardar cambios' : 'Agendar'}</button>
        </>)}
      </section>
    </div>
  );
}
