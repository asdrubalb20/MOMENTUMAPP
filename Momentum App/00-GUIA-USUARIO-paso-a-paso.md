# 00. Guía para el usuario — cómo usar esta carpeta paso a paso (sin errores)

Esta guía es para **ti** (no necesitas saber programar). Explica, en palabras simples, cómo aprovechar esta carpeta "Momentum App" para **manejar/mejorar tu app actual** o **crear una app nueva parecida**, con ayuda de una IA.

> 🧠 Idea clave: **tú no tienes que escribir código.** Tu trabajo es (1) darle a la IA esta carpeta como contexto, (2) pedirle en español lo que quieres, (3) confirmar y revisar. La IA hace el resto.

---

## ¿Qué es esta carpeta?

Es el **manual completo de Momentum**: cómo está hecha, cómo funciona y cómo recrearla. Son 10 archivos de texto. Los dos más importantes para ti son:
- **Este archivo (00)** → cómo usar todo.
- **Archivo 08** → el "prompt" (texto mágico) para crear una app nueva parecida.

---

## CASO A — Quiero que una IA me ayude a MANEJAR o MEJORAR mi app actual

**Paso 1.** Abre tu herramienta de IA que puede ver tu proyecto (por ejemplo Claude Code / la app de Claude en modo Código, que es con la que se construyó esto).

**Paso 2.** Asegúrate de que la IA tenga abierto el proyecto `momentum-next` (la carpeta de tu app).

**Paso 3.** Dile, en español, algo como:
> "Lee la carpeta **Momentum App** para entender todo el proyecto antes de trabajar."

**Paso 4.** Pídele el cambio que quieras, claro y concreto. Ejemplos:
> "Quiero agregar un botón para exportar la lista de pacientes a Excel."
> "En la ficha del paciente, quiero que se vea la edad al lado del nombre."

**Paso 5.** La IA te propondrá un **plan**. Léelo y responde "sí, hazlo" o pide ajustes. **No apruebes algo que no entiendas**: pídele que te lo explique en simple.

**Paso 6.** Deja que la IA **construya y pruebe**. Debe verificar que funciona (no solo suponerlo). Si te muestra una captura o un resultado, revísalo.

**Paso 7.** Cuando esté listo, la IA puede **publicarlo** (subirlo a internet). Como tu app la usan fisios reales, **confirma tú** antes de publicar: "sí, publícalo".

**Paso 8.** Abre la app en el navegador (https://momentumapp-alpha.vercel.app), **refresca la página** y revisa que el cambio esté. Si en el celular ves la versión vieja, cierra y abre el navegador de nuevo.

---

## CASO B — Quiero CREAR una app NUEVA parecida desde cero

**Paso 1.** Abre el archivo **`08-prompt-crear-app-similar.md`** de esta carpeta.

**Paso 2.** Busca la sección que dice **"## PROMPT"**. Copia **todo** ese texto (desde "Eres un ingeniero…" hasta el final del prompt).

**Paso 3.** Cambia lo que está entre `⟨corchetes⟩` (por ejemplo `⟨NOMBRE⟩` por el nombre de tu nueva app).

**Paso 4.** Pega ese texto en tu herramienta de IA y envíalo.

**Paso 5.** La IA te propondrá un **plan por fases**. Dile "empieza por la fase 1" y ve avanzando fase por fase. **No la apures**: es mejor una fase bien probada que todo a medias.

**Paso 6.** A medida que avance, la IA te pedirá crear algunas **cuentas gratuitas** (ver la lista abajo). Créalas cuando te lo pida y pégale a la IA los datos que necesite (con cuidado, ver "reglas de oro").

**Paso 7.** Al final tendrás una app nueva funcionando. Pídele a la IA que te haga **su propia carpeta de manual** igual que esta.

---

## Qué cuentas necesitas (solo si creas una app nueva — todas tienen plan gratis)

| Cuenta | Para qué | Dónde |
|--------|----------|-------|
| **GitHub** | Guardar el código | github.com |
| **Supabase** | Base de datos + usuarios + funciones | supabase.com |
| **Vercel** | Publicar la app en internet | vercel.com |
| **Anthropic** | La IA dentro de la app (opcional) | console.anthropic.com |
| **Google Cloud** | Conectar Google Calendar (opcional) | console.cloud.google.com |

No necesitas configurarlas tú a mano: la IA te guía paso a paso en cada una.

---

## ⭐ Reglas de oro para NO cometer errores

1. **Nunca publiques tus claves/contraseñas en lugares públicos.** Las claves secretas van en sitios privados (Supabase, Vercel), nunca dentro del código que se sube a GitHub. Si le pasas una clave a la IA en el chat, considera **cambiarla después** por seguridad.
2. **Usa cuentas de prueba, no las reales.** Para probar, entra con la cuenta de fisio de prueba, no con datos de pacientes reales.
3. **Prueba antes de publicar.** Pide siempre: "pruébalo y muéstrame que funciona antes de subirlo."
4. **Confirma tú lo que se publica.** La IA no debe publicar a producción sin tu "sí", porque la app la usan personas reales.
5. **Un cambio a la vez.** Es más fácil revisar y corregir si pides una cosa, la verificas, y luego sigues con la siguiente.
6. **Si algo se ve raro, no borres nada.** Dile a la IA: "algo salió mal, revísalo y arréglalo" — ella puede volver atrás.
7. **Guarda respaldos.** Pídele de vez en cuando: "guarda en memoria lo que hicimos hoy." Y no borres la carpeta "Momentum App".

---

## Mini-glosario (para entender a la IA)

- **Base de datos (Supabase):** donde se guardan pacientes, evaluaciones, etc.
- **Deploy / Publicar / Desplegar:** subir los cambios para que se vean en internet.
- **Producción:** la app real que usan los fisios (la de la dirección web).
- **Edge Function:** un "mini programa" en el servidor para cosas delicadas (como la IA).
- **RLS:** las reglas de seguridad que deciden quién puede ver qué.
- **Commit / Push:** guardar y enviar los cambios del código a GitHub.
- **Build:** el proceso que arma la app antes de publicarla (puede tardar 1–2 min).

---

## Si algo sale mal

- **La app no carga o da error tras un cambio:** dile a la IA "la app da error después del último cambio, revisa y arréglalo o devuélvelo como estaba."
- **Ves la versión vieja:** refresca la página o cierra y abre el navegador (el celular a veces guarda la versión anterior).
- **No entiendes un paso:** pide siempre "explícamelo como si no supiera de programación."
- **Dudas de publicar:** no publiques; primero pide que te lo muestren funcionando en una prueba.

---

## Resumen en 5 pasos

1. Abre tu IA con el proyecto.
2. Dile que **lea la carpeta "Momentum App"**.
3. Pide tu cambio en español, claro y de a uno.
4. Revisa el plan, deja que **pruebe**, y **confirma tú** antes de publicar.
5. Abre la app, refresca y verifica.
