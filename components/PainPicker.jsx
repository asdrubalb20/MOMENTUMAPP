'use client';

// Dolor 0-10 por botones. Sin tocar = sin registrar (distinto de 0 = sin dolor).
export default function PainPicker({ value, onChange }) {
  return (
    <div role="group" aria-label="Dolor de 0 a 10" style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 6, margin: '8px 0' }}>
      {[0,1,2,3,4,5,6,7,8,9,10].map(n => {
        const on = value === n;
        const col = n >= 7 ? 'var(--danger)' : n >= 4 ? '#e0b050' : 'var(--ok)';
        return (
          <button key={n} type="button" aria-pressed={on} onClick={() => onChange(on ? null : n)}
            style={{ height: 40, borderRadius: 9, fontSize: '.95rem', fontWeight: 600,
              border: '1px solid ' + (on ? col : 'var(--dim)'), background: on ? col : 'none', color: on ? '#1a1a1a' : 'var(--white)' }}>{n}</button>
        );
      })}
    </div>
  );
}
