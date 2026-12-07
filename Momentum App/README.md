# Manual de Momentum App

Este manual contiene **todo lo necesario para que una IA (o una persona) pueda operar, mantener, extender o recrear** la aplicación Momentum.

Momentum es una **aplicación web de gestión para fisioterapeutas**: manejan pacientes, evaluaciones, ejercicios, programas, sesiones clínicas, agenda y reportes, con asistencia de IA. Está en producción y en uso real.

- **App en línea:** https://momentumapp-alpha.vercel.app
- **Stack:** Next.js 14 (App Router, JSX) + Supabase (Postgres, Auth, Storage, Edge Functions) + Vercel. IA vía Anthropic (Claude Haiku).
- **Idioma:** español (Venezuela).

## Índice

0. 👉 [**Guía para el usuario — cómo usar esta carpeta paso a paso (sin errores)**](00-GUIA-USUARIO-paso-a-paso.md) — **empieza por aquí si no programas**
1. [Visión general y flujos de usuario](01-vision-general.md)
2. [Arquitectura, stack y cómo correr/desplegar](02-arquitectura-y-stack.md)
3. [Modelo de datos (tablas, RLS, funciones)](03-modelo-de-datos.md)
4. [Edge Functions (backend serverless)](04-edge-functions.md)
5. [Biblioteca clínica (ejercicios, programas, evaluación)](05-biblioteca-clinica.md)
6. [Guía para operar la app con una IA](06-guia-para-una-IA.md)
7. [Recomendaciones, deuda técnica y pendientes](07-recomendaciones.md)
8. [Prompt para crear una app similar desde cero](08-prompt-crear-app-similar.md)

## Resumen en una frase

> Una IA que quiera trabajar sobre Momentum debe: entender que es un Next.js App Router con componentes de cliente (`'use client'`) que hablan **directo** con Supabase (RLS como seguridad), que la lógica sensible y de IA vive en **Edge Functions de Supabase (Deno)**, y que todo se despliega con `git push` a `main` (Vercel auto-despliega). Las migraciones de base de datos y las funciones se aplican con el **conector MCP de Supabase**.

## Credenciales y accesos (dónde están, no sus valores)

- Claves y secretos **no se incluyen aquí por seguridad**. Ver [02-arquitectura-y-stack.md](02-arquitectura-y-stack.md) para la lista de variables de entorno y dónde vive cada valor real.
- Códigos de registro de rol (fisio/admin) y cuentas de prueba: ver [06-guia-para-una-IA.md](06-guia-para-una-IA.md).
