# Antojo

App para planificar qué comer, registrar lo que comiste con un toque y ver cómo te cayó. El foco es el bienestar: las calorías están, pero no mandan.

> **Estado: en desarrollo, sin publicar.** Todavía no hay un sitio para usarla. Funcionan en local el plan semanal, el registro, los eventos, los objetivos y el cierre del día. Las recetas, las tandas y la lista de compras están en desarrollo, todavía sin pasar a `main`. La carga por texto está hecha y probada con un proveedor de IA simulado, pero no anda con `npm run dev`: la base local compartida no publica las edge functions de Antojo. Lo demás está planificado.

## Qué hace hoy

- **Hoy**: registrar una comida habitual en dos toques, buscar alimentos o estimar rápido lo que comiste afuera. Calorías y macros contra tu objetivo, y se pueden ocultar.
- **Carga por texto**, opcional: escribir «dos empanadas y una cerveza», corregir lo que se entendió y recién ahí registrar. Usa tu propia clave de OpenRouter, Gemini, Claude o Grok. La IA solo reconoce los alimentos: los valores salen siempre del catálogo.
- **Semana**: planear cada comida, copiar la semana anterior y confirmar desde Hoy con «Comí esto», «Comí otra cosa» o «Lo salteé».
- **Cocina** (en desarrollo): recetas con sus porciones, «Cociné esto» para dejar sobras en la heladera, y planearlas o registrarlas con un toque.
- **Compras** (en desarrollo): la lista sale de lo planeado, con lo cocido pasado a crudo cuando hay dato. Se tacha y se le agrega sin conexión, y se sube al volver.
- **Instalable** (en desarrollo): se puede agregar a la pantalla de inicio del teléfono.
- **Eventos**: antes de una cita, un entrenamiento o un día exigente, tus criterios y sugerencias con su fuente; después, un «¿cómo salió?» opcional. Fuera del evento solo se ve una marca neutra.
- **Cierre del día**: energía, digestión, deseo, sueño y notas. Todo opcional.
- **Comidas**: tus comidas habituales, tus recetas y tus alimentos, además de un catálogo de 326. Lo revisó una IA, no una persona, y 15 siguen en duda: [cómo se armó](docs/catalogo.md).
- **Ajustes**: objetivos, apariencia, claves y modelos de IA, y exportar o borrar tus datos.

## Qué falta

- **Patrones**: con qué coincidió cada cosa, sin afirmar causas.

El orden de trabajo está en el [plan de la primera versión](plans/PRIMERA-VERSION-2026-12.md).

Antojo no da consejos médicos. No pregunta por alergias, embarazo ni medicación, así que sus sugerencias no los tienen en cuenta.

## Privacidad

- Cada persona ve solo sus datos, y puede exportarlos y borrarlos de verdad.
- Los datos no van cifrados campo por campo: quien administra la base puede leerlos. La app lo avisa y pide consentimiento antes de guardar algo.
- La carga por texto manda lo que escribís ahí al proveedor de IA que configuraste. Antojo no guarda ese texto, y sin configurarla no sale nada. Las claves de IA sí se guardan cifradas y no se vuelven a mostrar.
- Para usarla sin conexión, el dispositivo guarda la lista de compras y nada más. Se borra al cerrar la sesión.
- Sin analítica de terceros.

## Stack

- React 19, TypeScript y Vite
- Tailwind 4 con componentes propios sobre Radix, y un tema Material You con selector de color
- Supabase, con permisos por fila, y Guarnold ID como cuenta única
- Vitest y Playwright para las pruebas

## Uso

Pide Node 22 o superior.

```bash
npm install
npm run dev     # http://localhost:5184
npm test
npm run build
```

`npm run test:pwa` prueba, contra el build, que la app se instale, se actualice y que la lista ande sin conexión. No usa ninguna base; pide el Chromium de Playwright (`npx playwright install chromium`).

La app necesita una base de Supabase: sin sus variables, muestra cuáles faltan. Van en un `.env` con la forma de [`.env.example`](.env.example).

Las pruebas contra la base (`npm run test:integracion` y `npm run test:e2e`) usan la base local compartida del repo `guarnold-id`, que tiene que estar al lado de este.

## Estructura

```
docs/       dominio, evidencia y diseño
plans/      qué se va a construir y por qué
public/     cabeceras de seguridad y archivos estáticos
src/        la app
supabase/   migraciones y edge functions
tests/      pruebas
tools/      verificadores y despliegue
```

## Docs

- [Dominio](docs/dominio.md): conceptos, tablas, permisos y reglas de cálculo.
- [Evidencia](docs/evidencia.md): qué puede sugerir la app, con qué respaldo, y qué no.
- [Catálogo](docs/catalogo.md): de dónde salen los valores, cómo se controlan y qué está en duda.
- [Diseño](docs/diseno.md): el tema y las reglas de la interfaz.
- [Publicación](docs/publicacion.md): qué configurar la primera vez y cómo se publica.
- [Plan de la primera versión](plans/PRIMERA-VERSION-2026-12.md): alcance, decisiones y etapas.
- [AGENTS.md](AGENTS.md): reglas para trabajar en el repo con agentes de IA.

## Datos nutricionales

El catálogo usa estas fuentes:

- [USDA FoodData Central](https://fdc.nal.usda.gov/), de dominio público, para casi todos los valores nutricionales.
- Las etiquetas que publican las marcas, para 16 productos argentinos.
- La encuesta argentina ENNyS 2 (CC BY 4.0), para ver qué alimentos comunes faltan.

## Licencia

[MIT](LICENSE)
