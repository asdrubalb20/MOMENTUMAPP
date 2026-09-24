# 8. Prompt para crear una app similar desde cero

Este es un **prompt completo** que puedes entregarle a una IA (Claude, u otra con capacidad de escribir código) para generar una aplicación similar a Momentum. Cópialo tal cual, ajustando lo que esté entre `⟨corchetes⟩`.

---

## PROMPT

> Eres un ingeniero de software senior. Quiero que construyas, paso a paso, una **aplicación web de gestión para fisioterapeutas** llamada `⟨NOMBRE⟩`, en **español**. Trabaja de forma incremental: propón un plan, confírmalo conmigo, y ve construyendo y **probando de verdad cada parte** (no supongas que funciona; verifícalo). No incluyas secretos en el código; usa variables de entorno.
>
> ### Stack obligatorio
> - **Next.js 14 (App Router) en JavaScript/JSX** (sin TypeScript). Componentes de cliente con `'use client'`.
> - **Supabase** como backend: Postgres con **Row Level Security (RLS)**, Auth (email/contraseña), Storage y **Edge Functions (Deno)**.
> - **Vercel** para hosting (deploy por `git push` a `main`).
> - **IA con la API de Anthropic (Claude)** llamada **desde Edge Functions** usando *tool use* para salida estructurada. Para apps de IA, usa los modelos Claude más recientes disponibles.
> - Estilos: CSS global con variables CSS + estilos inline. Sin librería de UI. Diseño **mobile-first**, oscuro, limpio.
> - El cliente habla **directo** con Supabase; la seguridad vive en **RLS**, no en el frontend. Lo que necesite secretos o privilegios va en Edge Functions.
>
> ### Roles
> Tres roles en una tabla `profiles.role`: **paciente**, **fisio**, **admin**. El rol se asigna al registrarse según un **código** (fisio/admin) guardado en variable de entorno; sin código = paciente. Modelo **"clínica compartida"**: todos los fisios ven a todos los pacientes.
>
> ### Modelo de datos (tablas principales, todas con RLS)
> - `profiles` (id = auth.users.id, role, name, cedula, dob, phone, avatar_url).
> - `patients` (id, user_id, fisio_id nullable, name, age, phone, email, diagnosis, anamnesis jsonb, plan_sessions int).
> - `evaluations` (patient_id PK, eval_data jsonb, diagnosis jsonb, updated_at).
> - `sessions` (id, patient_id, fisio_id, title, date, notes, progress).
> - `assignments` (patient_id PK, exercises jsonb, frequency, assigned_by).
> - `week_assignments` (patient_id PK, program_id, start_date) y `week_logs`.
> - `custom_exercises` (id, fisio_id, section_id, name, zone, sets, level, intent, steps jsonb).
> - `attendance`, `notifications`, `completion_logs`, `app_config` (key/value, RLS sin políticas para secretos).
> - Define funciones SQL `my_role()` (rol del usuario actual) y úsala en las políticas RLS. Políticas: cada quien edita su propio `profiles`; fisios/admin (`my_role() in ('fisio','admin')`) gestionan todos los `patients` y tablas clínicas; el paciente solo ve lo suyo.
>
> ### Páginas
> `/` login · `/registro` (código decide rol) · `/recuperar` y `/reset` (contraseña) · `/fisio` (panel principal) · `/paciente` · `/admin` · `/privacidad` y `/terminos`.
>
> ### Panel del fisioterapeuta (lo más importante)
> - **Dashboard** con pestañas **Hoy** / **Pacientes**. Header con **foto de perfil subible** (Supabase Storage, bucket `avatars`, guardada en `profiles.avatar_url`), nombre/datos y métricas (nº pacientes, atendidos hoy, sesiones del mes). **Lupa de búsqueda global** (pacientes + ejercicios) y **campana de notificaciones**.
> - **Crear paciente** (ficha + cuenta) vía Edge Function con service role.
> - **Ficha del paciente** con: anamnesis (la llena el paciente), **evaluación por selección** (dolor EVA 0-10, fuerza Daniels 0-5, ROM, tono, inspección/palpación multi, análisis postural y de marcha), diagnóstico/pronóstico/objetivos/plan, **sesiones clínicas** (con dictado por voz), **ejercicios asignados** y **programa semanal** desde una biblioteca.
>
> ### Funciones de IA (Edge Functions, Claude con tool_choice forzado)
> 1. **Reporte por voz → campos de evaluación:** recibe un texto dictado y devuelve los campos de la evaluación respetando enums exactos; solo los campos mencionados.
> 2. **Sugeridor de pruebas especiales:** dado el diagnóstico/región + anamnesis, devuelve pruebas especiales **agrupadas por hipótesis diagnóstica**, cada una con qué evalúa y cómo interpretarla (para post-operatorios, qué valorar). El fisio marca cada prueba Positiva/Negativa/No realizada; se guarda en `evaluations.eval_data.special_tests`.
> 3. **Generador de informe:** a partir de toda la evaluación, devuelve un informe en **dos versiones** (paciente, lenguaje claro; y clínico, técnico), cada una con resumen, pronóstico, objetivos a corto y largo plazo y riesgos a corto plazo. Renderiza una **vista de informe con gráficos** (barras de dolor/fuerza/ROM) y branding, y permite **descargar en PDF** (html2canvas + jsPDF, import dinámico, nodo con fondo blanco y colores hex).
> - En TODAS las funciones de IA: autentica al llamador por su JWT, verifica rol fisio/admin con service role, fuerza `tool_choice` con un esquema estricto, y **filtra la salida a valores válidos**. La IA **sugiere**; el fisio revisa y confirma antes de guardar. Incluye el aviso "no sustituye el juicio clínico".
>
> ### Panel del paciente
> Ejercicios asignados (con dosis o **temporizador**), programa semanal que marca como hecho, anamnesis, y pestaña **"Mi progreso"** (sesiones del ciclo, ejercicios completados, evolución del dolor). El paciente **no** ve los detalles clínicos de las sesiones ni la evaluación.
>
> ### Integración opcional: Google Calendar (solo lectura)
> Flujo OAuth 2.0 con dos Edge Functions (callback sin verify_jwt que guarda tokens en una tabla `google_tokens`; y una que lee la agenda del día y **cruza el correo de los invitados con `patients.email`** para enlazar cada cita a un paciente). En la pestaña Hoy, muestra las citas del día y al tocar una, un resumen del paciente.
>
> ### Dictado por voz
> Web Speech API (`SpeechRecognition`, `es-ES`). En el handler `onresult`, recorre `e.results` **desde `e.resultIndex`** (no desde 0) y acumula los finales una sola vez, para que **Android no duplique palabras**. Hazlo un componente reutilizable (textarea + botón 🎤).
>
> ### Requisitos transversales
> - **Seguridad:** nunca secretos en el repo ni en `NEXT_PUBLIC_*` sensibles; RLS correcta en cada tabla; páginas legales de privacidad/términos.
> - **UX:** mobile-first, toasts (no `alert()`/`confirm()` nativos), confirmaciones inline para acciones destructivas, notificaciones al paciente cuando el fisio actúa.
> - **Operación:** instrucciones para correr en local (`npm run dev`), variables de entorno documentadas, y deploy por `git push`.
> - **Verificación:** después de cada funcionalidad observable, pruébala en el navegador y confirma la persistencia consultando la base de datos. No des nada por hecho sin probarlo.
>
> Empieza proponiéndome el plan por fases (auth y roles → modelo de datos y RLS → panel fisio y paciente → biblioteca de ejercicios → funciones de IA → informe PDF → integraciones). Cuando lo apruebe, construye la fase 1 y verifícala antes de seguir.

---

## Notas para quien use el prompt

- Ajusta el nombre, los colores de marca y el alcance clínico (regiones, ejercicios) a tu caso.
- Si no quieres IA al inicio, omite la sección de Edge Functions de IA y añádela después; el resto funciona igual.
- La biblioteca de ejercicios (`sections` + `exercises` + `weekPrograms`) es contenido que debes crear con un fisioterapeuta; es el corazón del valor clínico.
