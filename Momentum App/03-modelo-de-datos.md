# 3. Modelo de datos (Postgres / Supabase)

Esquema `public`. Todas las tablas tienen **RLS activado**. Los `id` son `uuid` salvo donde se indique. Columnas tal como existen hoy en producción.

## Tablas

### profiles
Perfil de cada usuario (1:1 con `auth.users`).
`id uuid (= auth.users.id)`, `role text` (paciente|fisio|admin), `name text`, `cedula text`, `dob date`, `phone text`, `avatar_url text`, `created_at timestamptz`.

### patients
Ficha clínica del paciente (puede existir sin cuenta vinculada).
`id uuid`, `user_id uuid` (→ auth.users del paciente, puede ser null), `fisio_id uuid` (puede ser null = sin fisio asignado), `name text`, `age int`, `phone text`, `email text`, `diagnosis text`, `section text`, `anamnesis jsonb`, `plan_sessions int` (nº de sesiones del ciclo), `created_at timestamptz`.

### evaluations
Evaluación fisioterapéutica (1 por paciente).
`patient_id uuid (PK)`, `eval_data jsonb` (todos los ítems de la evaluación + `special_tests[]` + `notes`), `diagnosis jsonb` (diagnóstico/pronóstico/objetivos/plan), `updated_at timestamptz`.

### sessions
Sesiones clínicas registradas por el fisio.
`id uuid`, `patient_id uuid`, `fisio_id uuid`, `title text`, `date date`, `notes text`, `progress text`, `created_at timestamptz`.

### assignments
Ejercicios asignados a un paciente (1 por paciente, se sobrescribe).
`patient_id uuid (PK)`, `exercises jsonb` (array de ejercicios), `frequency text`, `assigned_by uuid`, `assigned_at timestamptz`.

### assignment_history
Historial de asignaciones archivadas. `id`, `patient_id`, `exercises jsonb`, `frequency`, `assigned_at`, `archived_at`.

### week_assignments
Programa semanal asignado (1 por paciente).
`patient_id uuid (PK)`, `program_id text` (clave de `weekPrograms`), `start_date date`, `assigned_by uuid`, `assigned_at timestamptz`.

### week_logs
Entrenamientos del programa marcados como hechos.
`id uuid`, `patient_id`, `program_id text`, `week int`, `workout_idx int`, `date date`.

### completion_logs
Registro de ejercicios completados por el paciente.
`id uuid`, `patient_id`, `ex_id int`, `section_id text`, `date date`, `feeling text`, `note text`, `pain int`, `created_at`.

### custom_exercises
Ejercicios personalizados creados por un fisio.
`id uuid`, `fisio_id uuid`, `section_id text`, `name text`, `zone text`, `sets text` (dosis ya formateada, ej. "3 × 12 reps"), `level text`, `intent text`, `steps jsonb` (array de pasos), `created_at`.

### attendance
Asistencias que un fisio marcó ("Atendí hoy").
`id uuid`, `patient_id`, `fisio_id`, `date date`, `created_at`.

### appointments
Citas locales (legado; la portada ya usa Google Calendar). `id`, `fisio_id`, `patient_id`, `patient_name`, `date`, `time`, `notes`, `status`, `created_at`.

### notifications
Notificaciones para un usuario.
`id uuid`, `user_id uuid`, `title text`, `sub text`, `kind text`, `read bool`, `created_at`.

### google_tokens
Tokens OAuth de Google Calendar por fisio.
`fisio_id uuid (PK)`, `access_token text`, `refresh_token text`, `expiry timestamptz`, `email text`, `updated_at`.

### app_config
Configuración/secretos a nivel app (RLS activo SIN políticas → solo el service_role de las Edge Functions puede leer). Guarda `google_client_id` y `google_client_secret`.
`key text`, `value text`.

### Otras (presentes, poco o nada usadas hoy)
- `questionnaires` — cuestionarios/escalas (`type`, `items jsonb`, `answers jsonb`, `avg`, `pct`).
- `videos` — videos de ejercicios en storage (no usado activamente).

## Funciones de base de datos (para RLS)

- `my_role()` → `text`: devuelve el rol del usuario actual (`auth.uid()`), leído de `profiles`. Base de casi todas las políticas.
- `is_my_patient()` / `is_me_patient()` → `boolean`: ayudantes de pertenencia paciente/fisio.
- `list_fisios()` → `record`: lista pública mínima de fisios (para selección), sin exponer toda la tabla `profiles`.
- `handle_new_user()` → `trigger`: trigger de creación de usuario. **Importante:** en la práctica el perfil se crea/asegura desde la app al registrarse (upsert), porque el trigger no siempre cubre todos los casos. Si se recrea la app, confiar en la creación explícita del perfil en el registro.

## Modelo de seguridad RLS (resumen)

- **profiles:** política `own profile` (ALL donde `id = auth.uid()`) + `admin all profiles` (SELECT si `my_role()='admin'`). Un usuario solo lee/edita su propio perfil (clave para que al subir avatar funcione el update).
- **patients y tablas clínicas:** modelo **clínica compartida** → los fisios/admin (`my_role() in ('fisio','admin')`) ven y gestionan a TODOS los pacientes; el paciente ve solo lo suyo.
- **app_config:** RLS activo sin políticas → inaccesible a anon/usuarios; solo el service_role (Edge Functions) lo lee.

## Storage

- Bucket **`avatars`** (público). Políticas: lectura pública; insert/update solo `authenticated`. Las fotos se guardan como `<user.id>.<ext>`; la URL pública se guarda en `profiles.avatar_url`.
