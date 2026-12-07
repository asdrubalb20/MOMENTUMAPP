# 2. Arquitectura, stack y operación

## Stack tecnológico

- **Frontend/SSR:** Next.js 14 (App Router), React 18, **JSX (no TypeScript)**. Componentes casi todos de cliente (`'use client'`).
- **Estilos:** CSS global plano con variables CSS (`app/globals.css`), estilos inline en los componentes. Sin Tailwind ni librería de UI.
- **Backend como servicio:** Supabase
  - **Postgres** con **RLS** (Row Level Security) como capa de seguridad principal.
  - **Auth** (email/contraseña).
  - **Storage** (bucket `avatars` para fotos de perfil).
  - **Edge Functions** (Deno/TypeScript) para lógica sensible e IA.
- **IA:** API de Anthropic (modelo `claude-haiku-4-5`) vía Edge Functions, con *tool use* para salida estructurada.
- **Hosting:** Vercel (proyecto `momentumapp`), despliegue automático al hacer `git push` a `main`.
- **PDF:** `jspdf` + `html2canvas` (import dinámico en cliente).
- **Voz:** Web Speech API del navegador (`SpeechRecognition`, `es-ES`).

## Arquitectura en una imagen (texto)

```
Navegador (Next.js cliente, 'use client')
   │  supabase-js (@supabase/ssr, createBrowserClient)
   │      ├── consultas directas a tablas  ──►  Postgres + RLS  (seguridad por política)
   │      ├── auth (login/registro/reset)   ──►  Supabase Auth
   │      ├── storage (subir avatar)        ──►  Supabase Storage (bucket avatars)
   │      └── functions.invoke(...)         ──►  Edge Functions (Deno)
   │                                                 ├── create-patient
   │                                                 ├── parse-report      ─┐
   │                                                 ├── suggest-tests      ├─►  API Anthropic (Claude)
   │                                                 ├── generate-report   ─┘
   │                                                 ├── google-oauth-callback ─► Google OAuth
   │                                                 └── google-calendar-today ─► Google Calendar API
   └── git push main ──► Vercel (build Next) ──► producción
```

**Principio clave:** el cliente habla *directo* con Postgres; la seguridad NO está en el código del frontend sino en las **políticas RLS**. La lógica que necesita secretos (service role, API keys) o privilegios vive en **Edge Functions**.

## Estructura de carpetas

```
momentum-next/
├── app/
│   ├── layout.jsx            # layout raíz
│   ├── globals.css           # variables CSS y estilos base
│   ├── page.jsx              # login
│   ├── registro/page.jsx
│   ├── recuperar/page.jsx    ├── reset/page.jsx
│   ├── fisio/page.jsx        # panel fisio (el archivo más grande, ~1000 líneas)
│   ├── paciente/page.jsx     # panel paciente
│   ├── admin/page.jsx        # panel admin
│   ├── privacidad/page.jsx   ├── terminos/page.jsx
├── components/
│   ├── Toast.jsx             # toast de notificación efímera
│   ├── Notifications.jsx     # campana + panel con badge de no leídas
│   ├── Timer.jsx             # temporizador/cuenta regresiva de ejercicios
│   └── VoiceInput.jsx        # textarea + botón 🎤 Dictar (reutilizable)
├── lib/
│   ├── supabase.js           # cliente supabase del navegador
│   └── data.js               # BIBLIOTECA clínica: sections, exercises, weekPrograms, MOMENTUM_SCALE
├── supabase/                 # scripts SQL de referencia (schema, fixes, RLS)
│   ├── schema.sql, schema-v2.sql, schema-fix.sql,
│   ├── schema-admin.sql, schema-unassigned.sql, schema-clinic-shared.sql
├── .env.local                # variables de entorno (NO se commitea)
├── .claude/launch.json       # config para correr el dev server desde Claude Code
├── next.config.js, package.json, jsconfig.json
└── Momentum App/             # este manual
```

> Nota: las Edge Functions NO están como archivos en el repo; su código vive en Supabase (se despliegan con el conector MCP). El texto fuente actual de cada una está descrito en [04-edge-functions.md](04-edge-functions.md).

## Variables de entorno

En `.env.local` (y replicadas en Vercel como variables del proyecto). **Las `NEXT_PUBLIC_*` se incluyen en el bundle del navegador** (no son secretas de verdad); cambiarlas requiere **re-desplegar**.

| Variable | Dónde | Qué es |
|----------|-------|--------|
| `NEXT_PUBLIC_SUPABASE_URL` | cliente | URL del proyecto Supabase (`https://<ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | cliente | clave publicable/anon de Supabase |
| `NEXT_PUBLIC_FISIO_CODE` | cliente | código que al registrarse asigna rol fisio |
| `NEXT_PUBLIC_ADMIN_CODE` | cliente | código que al registrarse asigna rol admin |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | cliente | Client ID de Google OAuth (para Calendar) |

**Secretos del lado servidor** (en Supabase → Edge Functions → Secrets, NUNCA en el repo):

| Secreto | Usado por |
|---------|-----------|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | todas las Edge Functions |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` (opcional, default `claude-haiku-4-5`) | parse-report, suggest-tests, generate-report |
| credenciales de Google (`google_client_id`, `google_client_secret`) | guardadas en la tabla `app_config` (RLS sin políticas → solo service_role las lee), usadas por las funciones de Google |

## Cómo correr en local

Requiere Node.js. Hay un `.claude/launch.json` que arranca el dev server. Manualmente:

```bash
npm install
npm run dev   # http://localhost:3000
```

El cliente de Supabase apunta al proyecto real (no hay Supabase local), así que en dev se trabaja contra la base de datos de producción — cuidado con datos reales; usar cuentas de prueba.

## Cómo desplegar

1. `git add` + `git commit`.
2. `git push origin main`.
3. Vercel detecta el push y **auto-despliega** a producción. Estados: `BUILDING → READY` (o `ERROR`).
4. Para cambios de base de datos o Edge Functions: se aplican con el **conector MCP de Supabase** (migraciones / deploy de funciones), no con el push.

## Conectores MCP disponibles (para operar sin pegar SQL/manual a mano)

- **Supabase MCP** (proyecto ref `xguouudyrveqfpjsaujl`): `apply_migration`, `execute_sql`, `deploy_edge_function`, `list_tables`, `list_edge_functions`, `query_logs`, etc.
- **Vercel MCP**: `list_deployments`, `create_deployment`, `create_project_env`, etc.
