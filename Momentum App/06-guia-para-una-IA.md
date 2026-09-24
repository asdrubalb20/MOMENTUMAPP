# 6. Guía para operar Momentum con una IA

> ⚠️ **Este archivo puede terminar en el repositorio público de GitHub.** No escribas aquí claves, contraseñas ni códigos reales. Referencia dónde viven, no sus valores.

## Cómo trabaja esta app (mentalidad correcta)

1. **El frontend habla directo con Supabase.** No hay una capa de API propia en Next (salvo las páginas). Para leer/escribir datos, el componente usa `supabase.from('tabla')...`. La seguridad está en **RLS**, no en el código del cliente.
2. **Lo sensible va en Edge Functions** (secretos, IA, privilegios). Desde el cliente: `supabase.functions.invoke('slug', { body })`.
3. **Deploy = `git push origin main`** → Vercel auto-despliega. Cambios de DB/funciones = conector MCP de Supabase.

## Convenciones de código

- **JSX, no TypeScript.** Componentes de cliente con `'use client'` arriba.
- **Estilos inline** con variables CSS (`var(--accent)`, `var(--grey)`, `var(--border)`, `var(--adim)`, `var(--ok)`, `var(--danger)`, `var(--white)`, `var(--dim)`). Clases utilitarias: `card`, `btn`, `btn-ol`, `logo`.
- Patrón de datos típico en una página: `useState` para todo, un `init()` en `useEffect` que carga del usuario y sus datos, y funciones `async` que escriben a Supabase y luego refrescan estado.
- Toasts con el componente `Toast` + `showToast(msg)`. Evitar `alert()`/`confirm()` nativos (hay patrón de confirmación inline, ej. `confirmClear`).
- Notificaciones al paciente: insertar fila en `notifications` con `user_id` del paciente tras acciones del fisio.
- La IA siempre **sugiere** y el fisio **revisa antes de guardar**. Mantener ese framing.

## Cómo hacer cambios habituales

- **Nuevo campo de evaluación:** añadir a `EVAL_SECTIONS` en `app/fisio/page.jsx` **y** replicar su enum en la Edge Function `parse-report` (constante `OPTS`).
- **Nuevo ejercicio de biblioteca:** añadir a `exercises[seccion]` en `lib/data.js`.
- **Nueva Edge Function de IA:** copiar el patrón de `suggest-tests`/`generate-report` (auth por rol + Claude con `tool_choice` forzado y esquema estricto). Desplegar con MCP `deploy_edge_function`.
- **Migración de DB:** usar MCP `apply_migration` (nombre + SQL). Para storage, los buckets y políticas se crean con SQL (`insert into storage.buckets...`, `create policy ... on storage.objects`).

## Gotchas conocidos (importantes)

- **HMR de Next muestra errores de compiles intermedios** con números de línea viejos mientras editas por partes. No son reales; reiniciar el dev server da el compile limpio. Ha pasado varias veces.
- **La sesión de Supabase se guarda en COOKIES** (`sb-<ref>-auth-token.0/.1`, base64 de JSON), no en localStorage (por `@supabase/ssr`). Para obtener el access_token manualmente hay que reensamblar y `atob` esas cookies.
- **`NEXT_PUBLIC_*` se inyectan en build** → cambiarlas requiere re-desplegar en Vercel.
- **`html2canvas` + colores modernos:** el informe PDF usa solo colores hex e inline para evitar que html2canvas falle con funciones de color no soportadas. Mantener el nodo del informe (`reportRef`) con fondo blanco y estilos simples.
- **Dictado por voz en Android:** el handler `onresult` debe recorrer `e.results` desde `e.resultIndex` (no desde 0) o se duplican palabras. Aplica a `components/VoiceInput.jsx` y al reporte por voz del fisio.

## Verificación (regla no negociable del proyecto)

- **Probar todo de verdad, no suponer.** Tras cambios observables, levantar el dev server y verificar con herramientas de navegador (leer el DOM/consola), y confirmar persistencia consultando la base de datos (MCP `execute_sql`).
- Respaldar el avance a memoria/notas al llegar a ~80% del contexto.

## Accesos de prueba (valores fuera de este archivo)

- **Códigos de rol** (fisio/admin): están en `.env.local` como `NEXT_PUBLIC_FISIO_CODE` y `NEXT_PUBLIC_ADMIN_CODE`. No los publiques.
- **Cuenta de fisio de prueba:** `asdrubalb20+fisio.test@gmail.com` (la contraseña se guarda en las notas privadas del operador, no aquí). Es un alias de prueba, no el login real del dueño.
- Para fijar/resetear la contraseña de una cuenta de prueba desde el servidor: `update auth.users set encrypted_password = crypt('<nueva>', gen_salt('bf')) where email = '<correo de prueba>';` (solo en cuentas de prueba).

## Pendientes operativos del dueño (no de código)

- Conectar Google Calendar: agregar su correo como **usuario de prueba** en la pantalla de consentimiento de Google Cloud (o publicar la app) y pulsar "Conectar Google Calendar".
- En cada cita de Google Calendar, invitar al paciente con el **mismo correo** registrado en la app (así el evento se enlaza con su ficha).
- Subir una foto de perfil una vez (confirmar la subida a Storage) y descargar un PDF de informe una vez (revisar el formato).
