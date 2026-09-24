# 7. Recomendaciones, deuda técnica y mejoras futuras

## Buenas prácticas a mantener

- **Seguridad en RLS, no en el cliente.** Antes de confiar en una consulta, verificar que la política RLS correcta exista. Nunca exponer datos de `profiles`/`patients` a `anon`.
- **Secretos solo en el servidor** (Supabase Secrets / tabla `app_config` / Vercel env server-side). Nunca en el repo ni en `NEXT_PUBLIC_*`.
- **IA con human-in-the-loop:** la IA sugiere; el fisio revisa y guarda. Mantener el aviso legal ("no sustituye el juicio clínico").
- **Salida estructurada de IA:** usar `tool_choice` forzado + esquema con enums y filtrar la salida a valores válidos (como hace `parse-report`). Nunca parsear texto libre de la IA para datos estructurados.
- **Probar de verdad** cada cambio observable (navegador + consulta a la DB) antes de dar por hecho que funciona.

## Deuda técnica / riesgos actuales

- **`app/fisio/page.jsx` es muy grande** (~1000 líneas, todo en un archivo). Conviene extraer secciones (evaluación, informe, sesiones, dashboard) a componentes.
- **Enums duplicados** entre `EVAL_SECTIONS` (frontend) y `OPTS` (Edge `parse-report`). Riesgo de desincronización. Idealmente, una sola fuente compartida.
- **Edge Functions no versionadas en git** (viven solo en Supabase). Recomendable guardar su código fuente en `supabase/functions/<slug>/index.ts` en el repo para tener historial.
- **`jspdf`/`html2canvas` traen dependencias transitivas con vulnerabilidades** reportadas por `npm audit`. Evaluar alternativas (p. ej. `@react-pdf/renderer`) o fijar versiones.
- **Trabajo contra la base de datos de producción en dev** (no hay entorno de staging separado). Riesgo de tocar datos reales; usar siempre cuentas de prueba.
- **Modelo "clínica compartida"**: todos los fisios ven a todos los pacientes. Si en el futuro hay varias clínicas, habrá que introducir aislamiento por organización.
- **Códigos de rol en `NEXT_PUBLIC_*`**: cualquiera que lea el bundle puede registrarse como fisio/admin. Para endurecer, mover la asignación de rol a una Edge Function con código validado en servidor.

## Mejoras futuras sugeridas

- **Evolución del dolor y métricas en el tiempo** (gráfico de tendencia a partir de `sessions`/`completion_logs`) dentro del informe.
- **Historial de evaluaciones** (hoy `evaluations` es 1 por paciente y se sobrescribe; guardar versiones).
- **Exportar/compartir el informe** por enlace o correo, además del PDF.
- **Recordatorios** al paciente (adherencia a ejercicios) vía notificaciones/push.
- **Panel de métricas** para el admin (rendimiento por fisio, altas, adherencia).
- **Tests automatizados** (hoy la verificación es manual).
- **Internacionalización** si se expande fuera de Venezuela.

## Costos (orden de magnitud)

- **Supabase:** plan free/pro según uso.
- **Vercel:** plan hobby/pro.
- **Anthropic (Claude Haiku):** muy bajo por llamada; el gasto depende del volumen de reportes/sugerencias/informes.
- **Google Calendar API:** gratis (no pide tarjeta) para este uso de solo lectura.
