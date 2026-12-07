'use client';
import Icon from '@/components/Icon';
import PainPicker from '@/components/PainPicker';
import VoiceInput from '@/components/VoiceInput';
import { hoy } from '@/lib/fecha';
import { TECNICAS } from '@/lib/agenda';

export default function SesionRapida({ d, set, nombre, numero, anterior, saving, onSave, onClose }) {
  const tec = [...new Set([...TECNICAS, ...d.tec])];
  return (
    <div className="stack entra" style={{ paddingTop: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: -10 }}>
        <button className="ib" aria-label="Cerrar" onClick={onClose}><Icon n="x" /></button>
        <div style={{ flex: 1, minWidth: 0 }}><h1 style={{ fontSize: 20 }}>Sesión {numero}</h1><span className="mut sm">{nombre}</span></div>
        {anterior?.techniques?.length > 0 && <button className="btn-ol" onClick={() => set({ ...d, tec: anterior.techniques })}><Icon n="rep" size={18} />Repetir última</button>}
      </div>
      <section>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}><b style={{ fontSize: 18 }}>¿Cuánto duele hoy?</b>{anterior?.pain != null && <span className="mut sm">antes {anterior.pain}</span>}</div>
        <PainPicker value={d.pain} onChange={pain => set({ ...d, pain })} />
      </section>
      <section>
        <b style={{ fontSize: 18, display: 'block', marginBottom: 10 }}>¿Qué hicieron?</b>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {tec.map(t => <button key={t} className="chip" aria-pressed={d.tec.includes(t)} onClick={() => set({ ...d, tec: d.tec.includes(t) ? d.tec.filter(x => x !== t) : [...d.tec, t] })}>{t}</button>)}
        </div>
      </section>
      <section>
        <b style={{ fontSize: 18 }}>Nota</b>
        <VoiceInput value={d.notes} onChange={notes => set({ ...d, notes })} placeholder="Escribe o dicta cómo respondió" rows={4} />
      </section>
      <label className="sm mut">Fecha<input type="date" max={hoy()} value={d.date} onChange={e => set({ ...d, date: e.target.value })} /></label>
      <div className="foot"><div style={{ padding: '12px 20px 16px' }}>
        <button className="cta" disabled={saving || d.pain == null || !d.date} onClick={onSave}>{saving ? 'Guardando…' : d.pain == null ? 'Marca el dolor para guardar' : 'Guardar sesión'}</button>
      </div></div>
    </div>
  );
}
