# Diseño de la app

Cada app tiene su propio diseño y se define acá. No se impone uno común, y el agente no toca la
estética sin que el owner lo pida. Completar cada `[COMPLETAR POR PROYECTO]` al arrancar la app.

**El stack es común; el diseño de cada app es su tema.** Los componentes salen del registro de UI del hub
(`guarnold-hub/base-proyectos/docs/guides/registro-de-ui.md`) y no traen colores, tipografía ni formas propias: los toman de
las variables del tema. Lo que se decide acá son esos valores y las reglas de esta app, no la librería.

## Tema

**Tema: Material You (semilla #C2552D)**

**Material You: sí**

La segunda línea sale de la primera y es la que mira la skill `material-you`: las dos se cambian juntas.

- **Material You** (sí): colores de Material 3 generados desde la semilla de `tema-m3.json` (`npm run tema:generar` escribe
  `src/styles/tema-m3.css`, que no se edita). Es el único caso en que se usa la skill `material-you`.
- **Propio** (no): los valores se escriben a mano en `src/styles/tema.css`, según la línea de diseño de abajo. La skill no se
  instala.
- **A decidir**: se trata como «propio», con el tema neutro de la plantilla, hasta que el owner decida.

La semilla es la inicial: cada persona puede elegir otro color y el modo desde el selector de tema.

## Línea de diseño

Cálida y tranquila: ayuda a elegir y a notar cómo cae la comida, sin retar ni puntuar. No es una app de dieta.

## Decisiones

| Aspecto | Decisión |
|---|---|
| Modo claro / oscuro | Ambos con selector. Arranca siguiendo al sistema |
| Mobile o desktop primero | Mobile. Web instalable |
| Paleta | Semilla `#C2552D` (terracota) y selector con otros colores |
| Tipografía | Roboto Flex |
| Navegación | Cuatro destinos: Hoy (`/`), Semana (`/semana`), Comidas (`/comidas`) y Ajustes (`/ajustes`). Los eventos (`/eventos`) cuelgan de Semana, y las claves y modelos de IA (`/ajustes/ia`), de Ajustes. En el teléfono, barra inferior, con la cuenta en «Más»; desde 600 px, rail o drawer. Cocina y Patrones, después |
| Selector de tema | En Ajustes. En las pantallas anteriores al shell (entrar, sin acceso, consentimiento), botón flotante |

## Reglas propias

- **Calorías y macros van en un resumen chico y se pueden ocultar.** Sin rojo, sin «te pasaste», sin rachas ni puntajes.
- **Las sensaciones se cargan con un toque, de 1 a 5, y son siempre opcionales.**
- **Lo íntimo no se ve de pasada**: en Hoy y en Semana, todo evento muestra la misma marca neutra hasta tocarla, sin tipo ni nombre.
- **Un dato que falta se dice** («parcial», «sin dato»); nunca se muestra como cero.
- **La app habla de coincidencias**: «coincidió con», nunca «te causa».
