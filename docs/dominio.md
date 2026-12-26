# Dominio y modelo de datos

Modelo previsto. Los nombres finales de tablas y columnas se cierran en la primera migración.

## Conceptos

- **Alimento**: valores por 100 g, estado (crudo o cocido) y origen del dato. Los del catálogo son comunes; los propios, de cada persona.
- **Porción**: medida casera de un alimento (unidad, taza, plato, cucharada) y su peso en gramos.
- **Comida habitual o receta**: conjunto de ingredientes que se reutiliza. Las recetas llegan en la etapa 3.
- **Plan**: lo que se piensa comer, por día y momento.
- **Registro**: lo que se comió. Guarda una copia de sus nutrientes.
- **Estimación rápida**: comida de afuera, con nombre, tamaño y calorías opcionales. Lo que no se sabe queda sin dato.
- **Evento**: una cita, reunión o entrenamiento, con criterios propios («liviano», «sin ajo») y un «¿cómo salió?» posterior.
- **Sensación**: valor de 1 a 5 ligado a un día o a un evento. Tres grupos: energía y cansancio, digestión y cuerpo, deseo y
  respuesta sexual. En un evento íntimo se suma la calidad del encuentro.

No es el ánimo de GuarNote: acá se anota cómo cayó la comida. Las dos apps no comparten datos.

## Tablas previstas

| Tabla | Guarda | Etapa |
|---|---|---|
| `alimentos`, `porciones` | Catálogo común y alimentos propios | 1 |
| `comidas`, `ingredientes` | Comidas habituales y, después, recetas | 1 |
| `registros` | Lo comido, con copia de nutrientes | 1 |
| `dias` | Día completo, sueño y notas | 1 |
| `sensaciones` | Valores de 1 a 5, por día o evento | 1 |
| `objetivos` | Metas cargadas a mano, con `vigente_desde` | 1 |
| `preferencias` | Ocultar números y consentimiento | 1 |
| `plan` | Comidas planificadas y salteadas | 2 |
| `eventos` | Propósito, criterios y resultado | 2 |
| `tandas`, `listas` | Cocina y compras | 3 |

## Reglas

- **«Comido» se deduce de que exista un registro.** En el plan solo se guarda «salteado»: el mismo hecho no va en dos lugares.
- **Un nutriente sin dato queda vacío, nunca en cero**, y el total se marca como parcial.
- **El día corta a las 04:00**: una comida a las 03:59 es del día anterior.
- **Solo los días marcados como completos entran en promedios.** Sin esa marca, «no comí» y «no anoté» se confunden.
- **Una comida planificada sin respuesta queda «sin registrar»**: no suma ni cuenta como salteada.

## Datos nutricionales

- **Fuente**: USDA FoodData Central (SR Legacy y FNDDS), dominio público (CC0). Se carga con un script y no se importa entero.
- **Qué alimentos**: unos 300, elegidos con la encuesta argentina ENNyS 2 (CC BY 4.0, requiere atribución).
- **Descartadas**: ARGENFOODS (solo uso no comercial), BEDCA y las API pagas. Open Food Facts (ODbL) queda para el código de
  barras, en una tabla aparte y con atribución. SARA 2 no declara licencia.
- Cada alimento nace como «sin revisar» hasta que alguien lo confirma. El método de revisión está abierto.

## Privacidad

- Sin cifrado de campos, por decisión del owner: quien administra la base puede leer todo. La app lo dice y pide consentimiento
  antes de que un invitado cargue algo.
- Cada persona ve solo lo suyo, puede exportarlo y borrarlo de verdad.
- Sin analítica de terceros.
