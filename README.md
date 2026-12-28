# Antojo

App para planificar qué comer, registrar lo que comiste con un toque y ver cómo te cayó. El foco es el bienestar: las calorías están, pero no mandan.

> **Estado: en desarrollo, sin publicar.** Todavía no hay un sitio para usarla. Funciona en local: el plan semanal, el registro, los eventos, los objetivos y el cierre del día. Lo demás está planificado.

## Qué hace hoy

- **Hoy**: registrar una comida habitual en dos toques, buscar alimentos o estimar rápido lo que comiste afuera. Calorías y macros contra tu objetivo, y se pueden ocultar.
- **Semana**: planear cada comida, copiar la semana anterior y confirmar desde Hoy con «Comí esto», «Comí otra cosa» o «Lo salteé».
- **Eventos**: antes de una cita, un entrenamiento o un día exigente, tus criterios y sugerencias con su fuente; después, un «¿cómo salió?» opcional. Fuera del evento solo se ve una marca neutra.
- **Cierre del día**: energía, digestión, deseo, sueño y notas. Todo opcional.
- **Comidas**: tus comidas habituales y tus alimentos, además de un catálogo de 319. Lo revisó una IA, no una persona, y 26 siguen en duda: [cómo se armó](docs/catalogo.md).
- **Ajustes**: objetivos, apariencia, y exportar o borrar tus datos.

## Qué falta

- **Carga por texto**: escribir «dos empanadas y una cerveza» y confirmar lo que se entendió.
- **Cocina**: recetas, tandas, sobras y lista de compras que se tacha sin conexión.
- **Patrones**: con qué coincidió cada cosa, sin afirmar causas.

El orden de trabajo está en el [plan de la primera versión](plans/PRIMERA-VERSION-2026-12.md).

Antojo no da consejos médicos. No pregunta por alergias, embarazo ni medicación, así que sus sugerencias no los tienen en cuenta.

## Privacidad

- Cada persona ve solo sus datos, y puede exportarlos y borrarlos de verdad.
- Los datos no van cifrados campo por campo: quien administra la base puede leerlos. La app lo avisa y pide consentimiento antes de guardar algo.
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

La app necesita una base de Supabase: sin sus variables, muestra cuáles faltan. Van en un `.env` con la forma de [`.env.example`](.env.example).

Las pruebas contra la base (`npm run test:integracion` y `npm run test:e2e`) usan la base local compartida del repo `guarnold-id`, que tiene que estar al lado de este.

## Estructura

```
docs/       dominio, evidencia y diseño
plans/      qué se va a construir y por qué
public/     cabeceras de seguridad y archivos estáticos
src/        la app
supabase/   migraciones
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

El catálogo usa dos fuentes:

- [USDA FoodData Central](https://fdc.nal.usda.gov/), de dominio público, para los valores nutricionales.
- La encuesta argentina ENNyS 2 (CC BY 4.0), para ver qué alimentos comunes faltan.

## Licencia

[MIT](LICENSE)
