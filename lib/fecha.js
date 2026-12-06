// Todas las fechas de la app van en hora de la clínica, no en UTC ni en la del dispositivo.
export const TZ = 'America/Caracas';
export const diaLocal = d => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d));
export const hoy = () => diaLocal(Date.now());
export const fechaCorta = d => new Date(d).toLocaleDateString('es-VE', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' });
