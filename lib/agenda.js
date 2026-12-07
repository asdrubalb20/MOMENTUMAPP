import { hoy } from '@/lib/fecha';

export const ESTADOS = { agendada: 'Por confirmar', confirmada: 'Confirmada', completada: 'Atendido', no_asistio: 'No asistió', cancelada: 'Cancelada' };
export const COLOR_ESTADO = { agendada: 'var(--warn)', confirmada: 'var(--mut)', completada: 'var(--ok)', no_asistio: 'var(--danger)', cancelada: 'var(--mut)' };
export const TECNICAS = ['Terapia manual', 'Ondas de choque', 'Láser', 'Diatermia', 'Electrólisis', 'Fuerza', 'Movilidad', 'Piso pélvico', 'Educación'];
export const abierta = a => a.status === 'agendada' || a.status === 'confirmada';
export const ocupa = a => a.status !== 'cancelada' && a.status !== 'no_asistio';

export const aMin = t => { const [h, m] = String(t).split(':'); return +h * 60 + +m; };
export const aHora = n => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
export const hora12 = t => { const n = aMin(t), h = Math.floor(n / 60); return `${h % 12 || 12}:${String(n % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };

// fechas 'AAAA-MM-DD' tratadas como días, sin zona horaria
const D = f => new Date(f + 'T12:00:00Z');
export const masDias = (f, n) => { const d = D(f); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const lunesDe = f => masDias(f, -((D(f).getUTCDay() + 6) % 7));
export const diasEntre = (a, b) => Math.round((D(b) - D(a)) / 864e5);
export const diaTexto = (f, o = { weekday: 'long', day: 'numeric', month: 'long' }) => D(f).toLocaleDateString('es-VE', { timeZone: 'UTC', ...o });
export const cuando = f => f === hoy() ? 'hoy' : f === masDias(hoy(), 1) ? 'mañana' : 'el ' + diaTexto(f);

// teléfono venezolano a formato de WhatsApp (0412… → 58412…)
export function waLink(phone, texto = '') {
  let n = String(phone || '').replace(/\D/g, '');
  if (!n) return null;
  if (n.startsWith('00')) n = n.slice(2);
  else if (n.startsWith('0')) n = '58' + n.slice(1);
  else if (n.length === 10 && n.startsWith('4')) n = '58' + n;
  if (n.length < 10) return null;
  return `https://wa.me/${n}${texto ? '?text=' + encodeURIComponent(texto) : ''}`;
}

// ── Cupo de la unidad: hasta 3 pacientes a la vez entre todos los fisios (igual que unit_capacity() en la base)
export const CUPO = 3;
export const TURNOS = [510, 570, 630, 690, 750, 810, 870, 930]; // 8:30 am a 3:30 pm, cada hora
// mayor número de citas simultáneas entre el minuto m y m + dur
export function pico(citas, m, dur = 60) {
  const o = citas.filter(c => ocupa(c) && aMin(c.time) < m + dur && m < aMin(c.time) + c.duration_min)
    .map(c => [Math.max(m, aMin(c.time)), aMin(c.time) + c.duration_min]);
  return Math.max(0, ...o.map(([i]) => o.filter(([a, b]) => a <= i && i < b).length));
}
// agrupa las citas de un día por turno; lo que cae fuera del horario abre su propia fila
export function porTurno(citas) {
  const f = new Map();
  [...citas].sort((a, b) => aMin(a.time) - aMin(b.time)).forEach(c => {
    const t = aMin(c.time), m = TURNOS.find(x => x <= t && t < x + 60) ?? t;
    f.set(m, [...(f.get(m) || []), c]);
  });
  return f;
}
