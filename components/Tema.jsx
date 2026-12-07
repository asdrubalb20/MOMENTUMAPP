'use client';
import Icon from '@/components/Icon';

export default function Tema({ texto }) {
  function cambiar() {
    const r = document.documentElement, claro = r.dataset.theme !== 'claro';
    if (claro) r.dataset.theme = 'claro'; else delete r.dataset.theme;
    try { localStorage.setItem('tema', claro ? 'claro' : 'oscuro'); } catch (_) {}
  }
  return <button type="button" className={texto ? 'btn-ol' : 'ib'} aria-label="Cambiar entre oscuro y claro" onClick={cambiar}><Icon n="sun" size={texto ? 18 : 22} />{texto && 'Claro u oscuro'}</button>;
}
