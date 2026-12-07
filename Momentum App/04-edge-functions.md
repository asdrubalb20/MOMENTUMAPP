# 4. Edge Functions (backend serverless en Deno)

Las Edge Functions de Supabase contienen la lógica que necesita **secretos** o **privilegios** (service role, API keys). Todas comparten el mismo patrón base.

## Patrón común (plantilla)

```ts
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status, body) => new Response(JSON.stringify(body),
  { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  // 1. Autenticar al llamador con su JWT (anon key + Authorization header)
  const caller = createClient(SUPABASE_URL, ANON_KEY,
    { global: { headers: { Authorization: req.headers.get('Authorization') } } });
  const { data: { user } } = await caller.auth.getUser();
  if (!user) return json(401, { error: 'No autenticado' });
  // 2. Verificar rol con el cliente admin (service role)
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  const { data: prof } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (!['fisio','admin'].includes(prof?.role)) return json(403, { error: 'Solo fisioterapeutas' });
  // 3. Lógica...
});
```

- Desde el cliente se invocan con `supabase.functions.invoke('<slug>', { body: {...} })`.
- `verify_jwt: true` en todas salvo `google-oauth-callback` (que valida el JWT manualmente dentro del `state`).

## Funciones desplegadas

### create-patient  (verify_jwt: true)
El fisio crea la **ficha + cuenta** de un paciente en un solo paso.
- **Entrada:** `{ name, email, password, cedula, phone, dob }`.
- **Hace:** con service role crea el usuario en Auth, su `profiles` (role=paciente) y su `patients` (vinculado por `user_id`).
- **Salida:** `{ ok: true }` o `{ error }`.

### parse-report  (verify_jwt: true) — IA
Dictado → campos de evaluación (reporte por voz).
- **Entrada:** `{ transcript }` (texto dictado por el fisio).
- **Hace:** llama a Claude con `tool_choice` forzado (`fill_evaluation`) y un esquema que respeta los **enums exactos** de la evaluación; devuelve solo los campos mencionados.
- **Salida:** `{ ok: true, fields: {...} }` (pain, strength, rom, ..., diagnosis, prognosis, goals, plan).

### suggest-tests  (verify_jwt: true) — IA
Sugiere pruebas especiales según el diagnóstico/región.
- **Entrada:** `{ diagnosis, region?, context? }`.
- **Hace:** Claude con `tool_choice` (`suggest_special_tests`). Agrupa por hipótesis diagnóstica; para post-operatorios sugiere qué valorar (ROM, sensibilidad, cicatriz...).
- **Salida:** `{ ok, region, summary, groups: [{ hypothesis, tests: [{ name, assesses, positive }] }] }`. Máx 4 grupos, 5 pruebas c/u.

### generate-report  (verify_jwt: true) — IA
Genera el informe de evaluación en dos versiones.
- **Entrada:** `{ name, diagnosis, summary }` (el cliente arma `summary` con todos los datos de la evaluación).
- **Hace:** Claude con `tool_choice` (`build_report`).
- **Salida:** `{ ok, report: { patient: {...}, clinico: {...} } }`, cada versión con `resumen, pronostico, objetivos_corto[], objetivos_largo[], riesgos_corto[]`. `patient` = lenguaje claro para el paciente; `clinico` = técnico.

### google-oauth-callback  (verify_jwt: FALSE)
Callback del flujo OAuth de Google (lo abre Google, no el cliente, por eso sin verify_jwt).
- **Recibe:** `code` + `state` (base64 de `{ t: JWT del fisio, o: origin }`).
- **Hace:** valida el JWT del `state`, intercambia `code` por tokens usando las credenciales de `app_config`, guarda en `google_tokens` (service role), y redirige a `origin + /fisio?gcal=ok`.
- **redirect_uri fijo:** `https://<ref>.supabase.co/functions/v1/google-oauth-callback` (debe coincidir EXACTO en Google Cloud → Credenciales → URIs de redireccionamiento autorizados).

### google-calendar-today  (verify_jwt: true)
Trae la agenda del día del fisio desde Google Calendar (solo lectura).
- **Entrada:** `{ timeMin, timeMax }` (día local del cliente en ISO).
- **Hace:** lee `google_tokens`, refresca el access_token si expiró, llama a Calendar API (`primary/events`), y **cruza el correo de los invitados con `patients.email`** para enlazar cada evento a un paciente.
- **Salida:** `{ connected, email, events: [{ id, time, summary, patient: {id,name}|null, guests }] }`.

## Cómo desplegar/actualizar una Edge Function

Con el conector MCP de Supabase: `deploy_edge_function({ project_id, name, entrypoint_path:'index.ts', verify_jwt, files:[{name:'index.ts', content:'...'}] })`. Crea una nueva versión. Revisar invocaciones/errores con `query_logs` (servicio `edge-function`).

## Framing de seguridad de la IA

Todas las funciones de IA **sugieren**; el fisio revisa y edita antes de guardar (igual que el reporte por voz). Esto es coherente con los Términos ("no sustituye el juicio clínico profesional") y debe mantenerse en cualquier función nueva.
