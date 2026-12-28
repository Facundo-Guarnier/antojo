# Dominio y modelo de datos

Las etapas 1 y 2 ya están en las migraciones del esquema `antojo`. Lo de la etapa 3 es previsto.

## Conceptos

- **Alimento**: valores por 100 g, estado (crudo o cocido) y origen del dato. Los del catálogo son comunes; los propios, de cada persona.
- **Porción**: medida casera de un alimento (unidad, taza, plato, cucharada) y su peso en gramos.
- **Comida habitual o receta**: conjunto de ingredientes que se reutiliza. Las recetas llegan en la etapa 3.
- **Plan**: lo que se piensa comer, por día y momento. Es una comida habitual, o un nombre a ojo.
- **Registro**: lo que se comió. Guarda una copia de sus nutrientes.
- **Estimación rápida**: comida de afuera, con nombre, tamaño y calorías opcionales. Lo que no se sabe queda sin dato.
- **Evento**: una cita, reunión o entrenamiento, con criterios propios («liviano», «sin ajo») y un «¿cómo salió?» posterior.
- **Sensación**: valor de 1 a 5 ligado a un día o a un evento. Tres grupos: energía y cansancio, digestión y cuerpo, deseo y
  respuesta sexual. En un evento íntimo se suma la calidad del encuentro.

No es el ánimo de GuarNote: acá se anota cómo cayó la comida. Las dos apps no comparten datos.

## Tablas

| Tabla | Guarda | Etapa |
|---|---|---|
| `alimentos` | Nutrientes por 100 g. `dueno` vacío = catálogo común, de solo lectura | 1 |
| `porciones` | Medidas caseras de un alimento, en gramos | 1 |
| `comidas`, `ingredientes` | Comidas habituales y, después, recetas | 1 |
| `registros`, `registro_items` | Lo comido y la copia de lo que aportó cada cosa | 1 |
| `dias` | Día completo, horas y calidad de sueño, notas. Una fila por persona y día | 1 |
| `sensaciones` | Valor de 1 a 5 por día y grupo (`energia`, `digestion`, `deseo`). Las de un evento van en `eventos` | 1 |
| `objetivos` | Metas cargadas a mano, con `vigente_desde` | 1 |
| `preferencias` | Ocultar números y versión del consentimiento aceptado | 1 |
| `plan` | Comidas planeadas y si se saltearon. `comida_id` si es una habitual; si no, nombre, tamaño y calorías a ojo | 2 |
| `eventos` | Tipo, día, hora, criterios y «¿cómo salió?», con sus sensaciones de 1 a 5 | 2 |
| `tandas`, `listas` (previstas) | Cocina y compras | 3 |

- **Nutrientes**: `kcal`, `proteinas_g`, `carbohidratos_g`, `grasas_g`, `fibra_g`, `sodio_mg`, `calcio_mg` y `hierro_mg`.
- **Momentos**: `desayuno`, `almuerzo`, `merienda`, `cena` y `colacion`. En un registro es obligatorio; en una comida, no.
- **`registros.dia`** lo calcula la base desde `comido_en` y `zona`; lo que mande el cliente se pisa.
- **Tipos de evento**: `cita`, `intimo`, `reunion`, `entrenamiento`, `exigente` y `otro`. `encuentro` (calidad del encuentro) solo
  existe en `cita` e `intimo`.
- **`registros.plan_id`** dice qué comida planeada se resolvió con ese registro, haya sido esa u otra cosa. Hay uno solo por planeada:
  confirmarla dos veces devuelve el primero.
- **Al borrar un evento o una comida**, lo planeado queda, sin esa referencia.
- **Un ítem registrado no se edita**: `reemplazar_registro` cambia el registro por otro, con un `id` nuevo. También para el
  nombre de una estimación, que está copiado en su ítem.
- **Un alimento en uso en una comida no se puede borrar** (error `23503`): se archiva.
- **Al borrar una comida, un alimento o una porción**, lo ya registrado queda.

## Permisos

Toda lectura y escritura exige acceso a `antojo` y, si la cuenta tiene verificación en dos pasos, haberla pasado en esa sesión.
Cada persona ve y toca solo lo suyo. Crear o modificar exige además el consentimiento vigente, salvo en `preferencias`; borrar
no lo exige, para que quien lo retira pueda llevarse lo suyo: la pantalla de consentimiento le ofrece exportar y borrar. `anon` y `service_role` no entran al esquema.

El consentimiento se da guardando `consentimiento_version` en `preferencias`, y se retira dejándolo vacío. La fecha la pone la
base. Si cambia el texto, una migración sube `consentimiento_version_vigente()` y todos tienen que aceptar de nuevo.

## Funciones

| Función | Qué hace |
|---|---|
| `tengo_acceso()` | Si la cuenta tiene Antojo. Solo para elegir la pantalla |
| `puede_usar()` | Acceso más segundo paso cumplido |
| `consintio()` | Si aceptó la versión vigente del consentimiento |
| `consentimiento_version_vigente()` | La versión que hay que guardar al aceptar |
| `dia_logico(instante, zona)` | El día al que pertenece un instante, con corte a las 04:00 |
| `registrar_comida(p)` | Registra lo comido. Devuelve `{id, dia, repetido}` |
| `reemplazar_registro(viejos, p)` | Borra esos registros propios y registra `p`, todo o nada. Devuelve lo mismo |
| `guardar_comida(p)` | Crea una comida habitual o reemplaza una propia, con todos sus ingredientes. Devuelve su `id` |
| `borrar_mis_datos()` | Borra todo lo propio, también las preferencias. No borra la cuenta |

`registrar_comida` recibe esto. El `id` lo genera el cliente: si se repite, no se duplica y vale lo guardado la primera vez.

```json
{
  "id": "uuid", "comido_en": "2026-03-10T15:00:00Z", "zona": "America/Argentina/Buenos_Aires",
  "momento": "almuerzo", "nombre": "Arroz con pollo", "tipo": "detallado", "comida_id": null,
  "items": [{ "alimento_id": "uuid", "gramos": 150, "cantidad": 1, "porcion_nombre": "plato" }]
}
```

- `gramos` es el total del ítem, no el de una porción. Los nutrientes los calcula la base: si el cliente los manda, se ignoran.
- `plan_id`, opcional, ata el registro a una comida planeada. Si ya tenía uno, se devuelve ese con `repetido: true`.
- Una estimación lleva `"tipo": "estimacion"`, sin `items`, con `tamano` (`chica`, `normal`, `grande`) y `kcal` opcionales.

`reemplazar_registro` recibe en `viejos` el original y los `id` de intentos anteriores que quizás se guardaron. Si no existe
ninguno y `p` tampoco se había guardado, falla con `no_existe`: se borró o se corrigió desde otro lado. El nuevo conserva el `plan_id`.

`guardar_comida` recibe `{id?, nombre, momento?, favorita?, ingredientes: [{alimento_id, gramos, cantidad?, porcion_id?}]}`.
Reemplaza la lista entera de ingredientes. Si una porción ya no existe, el ingrediente queda con sus gramos y sin porción. Se archiva cambiando `archivada_en` en la tabla.

Errores con nombre, en el mensaje: `sin_acceso` y `sin_consentimiento` (código `42501`); `falta_id`, `id_en_uso`,
`items_invalidos`, `ingredientes_invalidos`, `alimento_no_disponible`, `plan_no_disponible` y `no_existe` (código `22023`).

Las pruebas están en `supabase/tests/` y se corren con `INTEGRACION=1 npx vitest run tests/integracion`, con la base compartida
de `guarnold-id` prendida.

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
