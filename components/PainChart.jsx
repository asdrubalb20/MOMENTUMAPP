// Evolución del dolor en barras: la última resaltada.
export default function PainChart({ values }) {
  const v = values.slice(-10);
  return (
    <div role="img" aria-label={`Dolor registrado: ${v.join(', ')}`} style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 104 }}>
      {v.map((n, i) => (
        <div key={i} style={{ flex: 1, maxWidth: 80, textAlign: 'center' }}>
          <span className="xs">{n}</span>
          <div style={{ height: Math.max(3, n * 8), background: i === v.length - 1 ? 'var(--ac)' : 'var(--ls)' }} />
        </div>
      ))}
    </div>
  );
}
