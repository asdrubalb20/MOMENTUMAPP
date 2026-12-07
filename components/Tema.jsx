'use client';
import Icon from '@/components/Icon';

export default function Tema() {
  function cambiar() {
    const r = document.documentElement, claro = r.dataset.theme !== 'claro';
    if (claro) r.dataset.theme = 'claro'; else delete r.dataset.theme;
    try { localStorage.setItem('tema', claro ? 'claro' : 'oscuro'); } catch (_) {}
  }
  return <button type="button" className="ib" aria-label="Cambiar entre oscuro y claro" onClick={cambiar}><Icon n="sun" /></button>;
}
