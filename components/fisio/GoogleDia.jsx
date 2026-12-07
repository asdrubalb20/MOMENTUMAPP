'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { hora12 } from '@/lib/agenda';

// Conexión con Google y eventos personales del día (solo los ve su dueño).
export default function GoogleDia({ dia, onConnect, showToast }) {
  const [g, setG] = useState(null);
  const [vez, setVez] = useState(0);
  const [seguro, setSeguro] = useState(false);
  useEffect(() => {
    let vivo = true;
    setG(x => x?.connected ? { ...x, events: null } : null);
    supabase.functions.invoke('google-sync', { body: { action: 'day', date: dia } })
      .then(({ data, error }) => { if (vivo) setG(error ? { error: true } : data); });
    return () => { vivo = false; };
  }, [dia, vez]);

  async function desconectar() {
    const { error } = await supabase.functions.invoke('google-sync', { body: { action: 'disconnect' } });
    showToast(error ? '⚠️ No se pudo desconectar' : 'Google Calendar desconectado');
    setSeguro(false); setVez(v => v + 1);
  }

  return (
    <section>
      <h2 className="st" style={{ marginBottom: 10 }}>/ google <b>calendar.</b></h2>
      {!g ? <p className="mut">Cargando…</p> : g.error ? <p className="mut">No se pudo consultar Google Calendar.</p> : !g.connected ? (
        <div className="card">
          <p style={{ marginBottom: 12 }}>{g.needsReconnect ? 'La conexión con Google venció. Vuelve a conectarla para que tu agenda siga sincronizada.' : 'Conecta tu cuenta y tus citas estarán en un calendario llamado “Momentum”. Lo que muevas allá o aquí se actualiza en los dos.'}</p>
          <button className="btn" onClick={onConnect}>{g.needsReconnect ? 'Volver a conectar' : 'Conectar Google Calendar'}</button>
        </div>
      ) : (<>
        <p className="mut sm">{g.problem ? 'La última sincronización falló. Se reintenta sola.' : 'Sincronizado en los dos sentidos'} · {g.email}</p>
        {g.events?.length > 0 && <p style={{ marginTop: 12 }}><b>Tus eventos personales</b> <span className="mut sm">(solo los ves tú)</span></p>}
        {g.events?.map(ev => <div key={ev.id} className="row" style={{ minHeight: 48 }}><span style={{ width: 76, fontWeight: 700 }}>{ev.time ? hora12(ev.time) : 'Todo el día'}</span><span>{ev.summary}</span></div>)}
        <button className="btn-ol" style={{ marginTop: 12 }} onClick={() => seguro ? desconectar() : setSeguro(true)}>{seguro ? 'Sí, desconectar' : 'Desconectar'}</button>
      </>)}
    </section>
  );
}
