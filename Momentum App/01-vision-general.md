# 1. Visión general y flujos de usuario

## Qué es Momentum

Herramienta de apoyo para la gestión de tratamientos de fisioterapia. **No sustituye el juicio clínico**; es una ayuda organizativa y de documentación, con asistencia de IA que **sugiere** y el profesional **revisa y confirma**.

## Roles de usuario

Cada usuario tiene un perfil (`profiles.role`) con uno de tres roles:

| Rol | Cómo se obtiene | Qué puede hacer |
|-----|-----------------|-----------------|
| **paciente** | Registro normal (sin código) o lo crea un fisio | Ver sus ejercicios asignados, su programa semanal, completar anamnesis, marcar ejercicios hechos, registrar dolor, ver "Mi progreso" |
| **fisio** | Registro con el **código de fisio** | Ver a TODOS los pacientes (clínica compartida), crear fichas y cuentas de pacientes, evaluar, asignar ejercicios/programas, registrar sesiones, usar IA (pruebas sugeridas, reportes por voz, informes PDF), agenda Google Calendar |
| **admin** | Registro con el **código de admin** | Todo lo del fisio + panel `/admin` (dashboard de la clínica, reasignar pacientes) |

> **Modelo "clínica compartida":** todos los fisios ven a todos los pacientes. No hay aislamiento por fisio. Esto es intencional (clínica pequeña con varios fisios).

## Rutas (páginas) de la app

Todas en `app/<ruta>/page.jsx` (Next App Router):

- `/` → login (`app/page.jsx`)
- `/registro` → registro; el código introducido decide el rol (paciente/fisio/admin)
- `/recuperar` → pedir correo de recuperación de contraseña
- `/reset` → fijar nueva contraseña (destino del enlace de correo)
- `/fisio` → **panel del fisioterapeuta** (el más grande; dashboard + ficha de paciente)
- `/paciente` → panel del paciente
- `/admin` → panel de administración
- `/privacidad` y `/terminos` → páginas legales (necesarias para el consentimiento OAuth de Google)

## Flujo del fisioterapeuta (el principal)

1. **Dashboard** con pestañas **Hoy** y **Pacientes**:
   - Header: foto de perfil (subible), nombre/datos y 4 métricas (pacientes, atendidos hoy, sesiones del mes, agenda de hoy). Lupa 🔍 de búsqueda global (pacientes + ejercicios) y campana 🔔 de notificaciones.
   - **Hoy:** agenda del día desde Google Calendar (si está conectado); al tocar un paciente se despliega un resumen (diagnóstico, sesión actual/realizadas) con botón "Abrir ficha".
   - **Pacientes:** crear paciente (ficha + cuenta), añadir ejercicio personalizado, buscar y lista; botón "Atendí hoy" (registra asistencia).
2. **Ficha del paciente** (al abrir uno):
   - **Anamnesis** (la completó el paciente).
   - **Reporte por voz**: dicta y la IA rellena campos de la evaluación.
   - **Evaluación por selección**: dolor (EVA), fuerza, ROM, tono, inspección/palpación, análisis postural y de marcha.
   - **Pruebas especiales (IA)**: botón sugiere pruebas agrupadas por hipótesis; el fisio marca Positiva/Negativa/No realizada.
   - **Diagnóstico, pronóstico, objetivos y plan**.
   - **Informe de evaluación (IA)**: genera informe en versión paciente y versión clínica, con gráficos; descarga en PDF.
   - **Sesiones clínicas**: registra cada sesión (con dictado por voz); define el ciclo (`plan_sessions`).
   - **Ejercicios asignados** + **programa semanal** (de la biblioteca o personalizados).

## Flujo del paciente

1. Se registra (o lo crea el fisio) → entra a `/paciente`.
2. Completa su **anamnesis** (historia clínica).
3. Ve sus **ejercicios** asignados (con dosis o temporizador) y su **programa semanal**; los marca como hechos.
4. Pestaña **"Mi progreso"**: sesiones realizadas/restantes del ciclo, ejercicios completados, evolución del dolor.
5. Recibe **notificaciones** (campana) cuando el fisio asigna/actualiza algo.

> El paciente **NO** ve los detalles clínicos de las sesiones ni la evaluación completa del fisio (decisión de diseño).

## Flujo del admin

- Panel `/admin`: dashboard de la clínica y reasignación de pacientes entre fisios.
