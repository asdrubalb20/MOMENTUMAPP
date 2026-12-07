'use client';

// Dolor 0-10 por botones. Sin tocar = sin registrar (distinto de 0 = sin dolor).
export default function PainPicker({ value, onChange }) {
  return (
    <div role="group" aria-label="Dolor de 0 a 10" style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 6, margin: '8px 0' }}>
      {[0,1,2,3,4,5,6,7,8,9,10].map(n => (
        <button key={n} type="button" className="chip" aria-pressed={value === n} onClick={() => onChange(value === n ? null : n)}
          style={{ minHeight: 48, fontSize: 18, padding: 0 }}>{n}</button>
      ))}
    </div>
  );
}
