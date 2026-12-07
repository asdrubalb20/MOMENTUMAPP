import { CUPO } from '@/lib/agenda';

// Tres casillas: llenas = pacientes a esa hora.
export default function Cupo({ n }) {
  const lleno = n >= CUPO;
  return (
    <span aria-label={`${n} de ${CUPO} cupos ocupados`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      {Array.from({ length: CUPO }, (_, i) => <span key={i} style={{ width: 11, height: 11, background: i < n ? (n > CUPO ? 'var(--danger)' : 'var(--ac)') : 'none', border: i < n ? 0 : '1px solid var(--ls)' }} />)}
      <span className="xs" style={{ marginLeft: 4, color: n > CUPO ? 'var(--danger)' : 'var(--mut)', fontWeight: lleno ? 700 : 400 }}>{n > CUPO ? `${n}, excede el cupo` : lleno ? 'Lleno' : `${n} de ${CUPO}`}</span>
    </span>
  );
}
