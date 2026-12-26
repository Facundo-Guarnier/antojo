# Antojo

App para planificar qué comer, registrar lo que comiste con un toque y ver cómo te cayó. El foco es el bienestar: las calorías están, pero no mandan.

> **Estado: en diseño.** El repo tiene el alcance, el modelo de datos y la base técnica. Las funciones todavía no están programadas.

## Funcionalidades previstas

- **Hoy**: registrar comidas habituales en pocos toques, o estimar rápido lo que comiste afuera. Calorías y macros contra tu objetivo, y se pueden ocultar.
- **Semana**: armar el plan y confirmar cada comida con «comí esto», «comí otra cosa» o «lo salteé».
- **Sensaciones**: energía, digestión, deseo y sueño. Todo opcional.
- **Comidas con propósito**: antes de una cita, un entrenamiento o un día exigente, con tus criterios, sugerencias con fuente y un «¿cómo salió?» después.
- **Cocina**: recetas, tandas, sobras y lista de compras que se tacha sin conexión.
- **Patrones**: con qué coincidió cada cosa, sin afirmar causas.

El orden de trabajo está en el [plan de la primera versión](plans/PRIMERA-VERSION-2026-12.md).

Antojo no da consejos médicos. No pregunta por alergias, embarazo ni medicación, así que sus sugerencias no los tienen en cuenta.

## Privacidad

- Cada persona ve solo sus datos, y va a poder exportarlos y borrarlos de verdad.
- Los datos no van cifrados campo por campo: quien administra la base puede leerlos. La app lo va a avisar antes de guardar algo.
- Sin analítica de terceros.

## Stack

- React 19, TypeScript y Vite
- Tailwind 4 con componentes propios sobre Radix, y un tema Material You con selector de color
- Supabase, con permisos por fila, y Guarnold ID como cuenta única
- Vitest para las pruebas

## Uso

Pide Node 22 o superior.

```bash
npm install
npm run dev     # http://localhost:5184
npm test
npm run build
```

Por ahora no hace falta configurar nada. Cuando la app use la base, las variables van en un `.env` con la forma de [`.env.example`](.env.example).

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

- [Dominio](docs/dominio.md): conceptos, tablas previstas y reglas de cálculo.
- [Evidencia](docs/evidencia.md): qué puede sugerir la app, con qué respaldo, y qué no.
- [Diseño](docs/diseno.md): el tema y las reglas de la interfaz.
- [Plan de la primera versión](plans/PRIMERA-VERSION-2026-12.md): alcance, decisiones y etapas.
- [AGENTS.md](AGENTS.md): reglas para trabajar en el repo con agentes de IA.

## Datos nutricionales

El catálogo se va a armar con dos fuentes:

- [USDA FoodData Central](https://fdc.nal.usda.gov/), de dominio público, para los valores nutricionales.
- La encuesta argentina ENNyS 2 (CC BY 4.0), para elegir qué alimentos incluir.

## Licencia

[MIT](LICENSE)
