# 5. Biblioteca clínica y estructuras de evaluación

Todo esto vive en `lib/data.js` (datos estáticos del frontend) y en constantes dentro de `app/fisio/page.jsx`.

## `sections` (regiones y categorías de ejercicios)

Array de objetos `{ id, name, icon, desc, zones[] }`. IDs usados como clave en `exercises` y en `custom_exercises.section_id`:

- Regiones anatómicas: `hombro`, `rodilla`, `lumbar`, `cervical`, `codo`, `muneca`, `tobillo`, `cadera`, `pisopelvico`.
- Categorías: `dolor`, `tendinopatia`, `postoperatorio`, `general`.
- Ejercicios de los programas semanales: `prog_hombro`, `prog_tobillo`, `prog_cadera`, `prog_rodilla`.

## `exercises` (biblioteca de ejercicios)

Objeto keyed por `section.id`; cada valor es un array de ejercicios:

```js
{ id:101, name:'Péndulo de Codman', zone:'Movilidad',
  sets:'2 × 2 min c/dirección', level:'Básico',
  intent:'Para qué sirve clínicamente...',
  steps:['paso 1','paso 2', ...] }
```

- `id` numérico único; `zone` (Movilidad/Fortalecimiento/Estiramiento/Calentamiento/Fuerza); `sets` = dosis ya escrita; `level` (Básico/Intermedio/Avanzado); `intent` = intención clínica; `steps` = pasos de ejecución.
- Al asignar, el fisio selecciona ejercicios y se guardan en `assignments.exercises` (con `sectionId`).

## `weekPrograms` (programas semanales)

Objeto keyed por `program_id` (`hombro`, `tobillo`, `cadera`, `rodilla`):

```js
hombro: {
  name:'Hombro Fuerte', icon:'💪', desc:'... 4 semanas, 5 entrenamientos/semana.',
  weeks: [                      // array de semanas
    [                           // cada semana = array de entrenamientos
      { t:'Entrenamiento 1',
        w:['calentamiento 1','calentamiento 2'],   // warmup
        m:['trabajo principal 1','trabajo principal 2'] }, // main
      ...
    ],
    ...
  ]
}
```

El paciente sigue el programa y marca entrenamientos hechos → `week_logs` (week, workout_idx).

## `MOMENTUM_SCALE`

Array de referencia para escalas/cuestionarios (al final de `lib/data.js`).

## Estructuras de la evaluación (en `app/fisio/page.jsx`)

### `AN_FIELDS` — Anamnesis (la llena el paciente)
Pares `[clave, etiqueta]`: `reason` (motivo), `since` (desde cuándo), `origin` (cómo comenzó), `painMov` (dolor 0-10), `aggrav` (qué lo empeora), `relief` (qué lo alivia), `history` (antecedentes), `activity` (actividad/trabajo). Se guardan en `patients.anamnesis` (jsonb).

### `EVAL_SECTIONS` — Evaluación por selección (la llena el fisio)
Secciones con campos tipados (`range` 0-10, `select` con enum, `multi` multiselección). Se guardan en `evaluations.eval_data`:
- **Dolor y físico:** `pain` (EVA 0-10), `strength` (Daniels 0-5), `rom` (rango), `tone` (tono).
- **Inspección y palpación:** `inspection[]`, `palpation[]` (multi).
- **Análisis postural:** `post_head`, `post_shoulders`, `post_spine`, `post_pelvis`, `post_knees`, `post_feet`.
- **Análisis de marcha:** `gait_pattern`, `gait_step`, `gait_cadence`, `gait_base`, `gait_phase`, `gait_aid`.
- Además: `special_tests[]` (pruebas sugeridas por IA con su resultado) y `notes`.

> Los **enums exactos** de cada `select`/`multi` están duplicados en la Edge Function `parse-report` (constante `OPTS`). Si se agregan/cambian opciones en el frontend, **actualizar también `parse-report`** para que la IA use valores válidos.

### `DX_FIELDS` — Diagnóstico y plan (la llena el fisio)
`diagnosis`, `prognosis`, `goals`, `plan`. Se guardan en `evaluations.diagnosis` (jsonb). El `diagnosis` también se refleja en `patients.diagnosis` (texto corto).

### `ROM_PCT` — mapa para el gráfico del informe
Convierte el valor de ROM a porcentaje (Completo=100, Leve=75, Moderada=50, Severa=25, Mínima=10).
