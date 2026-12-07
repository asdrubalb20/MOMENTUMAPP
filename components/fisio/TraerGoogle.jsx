'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import Icon from '@/components/Icon';
import { diaTexto, hora12 } from '@/lib/agenda';

// Elegir qué eventos del Google personal son citas y copiarlos a Momentum.
export default function TraerGoogle({ onClose, onDone, onConnect, showToast }) {
  const [g, setG] = useState(null);
  const [sel, setSel] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const [vez, setVez] = useState(0);
  useEffect(() => {
    let vivo = true;
    setG(null);
    supabase.functions.invoke('google-sync', { body: { action: 'import_list' } }).then(({ data, error }) => {
      if (!vivo) return;
      setG(error ? { error: true } : data);
      setSel(new Set((data?.events || []).filter(e => e.patient).map(e => e.id)));
    });
    return () => { vivo = false; };
  }, [vez]);
  const evs = g?.events || [], dias = [...new Set(evs.map(e => e.date))];
  const poner = (ids, on) => setSel(s => { const n = new Set(s); ids.forEach(i => on ? n.add(i) : n.delete(i)); return n; });

  async function traer() {
    setBusy(true);
    const { data, error } = await supabase.functions.invoke('google-sync', { body: { action: 'import', ids: [...sel] } });
    setBusy(false);
    if (error || data?.imported == null) return showToast('⚠️ No se trajeron las citas. Intenta de nuevo.', 6000);
    showToast(`✓ ${data.imported} ${data.imported === 1 ? 'cita traída' : 'citas traídas'} a Momentum`, 5000);
    onDone(); onClose();
  }

  return (
    <div className="velo" onClick={e => e.target === e.currentTarget && !busy && onClose()}>
      <section className="hoja" role="dialog" aria-modal="true" aria-label="Traer citas de Google" style={{ paddingBottom: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h2 style={{ fontSize: 22 }}>Traer citas de Google</h2><button className="ib" aria-label="Cerrar" disabled={busy} onClick={onClose}><Icon n="x" /></button></div>
        {!g ? <p className="mut" style={{ paddingBottom: 24 }}>Buscando en tu calendario personal…</p>
          : g.error ? <div style={{ paddingBottom: 24 }}><p style={{ marginBottom: 12 }}>No se pudo leer tu Google Calendar.</p><button className="btn" onClick={() => setVez(v => v + 1)}>Reintentar</button></div>
          : !g.connected ? <div style={{ paddingBottom: 24 }}><p style={{ marginBottom: 12 }}>Primero conecta tu Google Calendar.</p><button className="btn" onClick={onConnect}>Conectar Google Calendar</button></div>
          : !evs.length ? <p style={{ paddingBottom: 24 }}>No quedan citas por traer en los próximos 90 días.</p> : (<>
          <p className="mut">Marca las que son pacientes. Ya marqué las que coinciden con una ficha. Lo personal déjalo sin marcar.</p>
          <div style={{ display: 'flex', gap: 8 }}><button className="btn-ol" onClick={() => poner(evs.map(e => e.id), true)}>Marcar todas</button><button className="btn-ol" onClick={() => setSel(new Set())}>Quitar todas</button></div>
          <div>{dias.map(d => (
            <div key={d} style={{ marginBottom: 10 }}>
              <b style={{ display: 'block', padding: '8px 0 2px' }}>{diaTexto(d).replace(/^./, c => c.toUpperCase())}</b>
              {evs.filter(e => e.date === d).map(e => (
                <label key={e.id} className="row" style={{ minHeight: 56, cursor: 'pointer', gap: 12 }}>
                  <input type="checkbox" checked={sel.has(e.id)} onChange={x => poner([e.id], x.target.checked)} style={{ width: 22, height: 22, minHeight: 0, flexShrink: 0, accentColor: 'var(--cta)' }} />
                  <span style={{ width: 70, fontWeight: 700, flexShrink: 0 }}>{hora12(e.time)}</span>
                  <span style={{ minWidth: 0 }}><b style={{ overflowWrap: 'anywhere' }}>{e.summary}</b><span className="mut xs">{e.patient ? `Ficha: ${e.patient}` : 'Sin ficha'}</span></span>
                </label>
              ))}
            </div>
          ))}</div>
          <div style={{ position: 'sticky', bottom: 0, background: 'var(--s0)', padding: '12px 0 20px' }}><button className="cta" disabled={busy || !sel.size} onClick={traer}>{busy ? 'Trayendo…' : sel.size ? `Traer ${sel.size} ${sel.size === 1 ? 'cita' : 'citas'}` : 'Marca al menos una'}</button></div>
        </>)}
      </section>
    </div>
  );
}
