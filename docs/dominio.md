# Dominio y modelo de datos

Las etapas 1 y 2 ya están en las migraciones del esquema `antojo`. También la carga por texto con IA. Lo de
la etapa 3 es previsto.

## Conceptos

- **Alimento**: valores por 100 g, estado (crudo o cocido) y origen del dato. Los del catálogo son comunes; los propios, de cada persona.
- **Porción**: medida casera de un alimento (unidad, taza, plato, cucharada) y su peso en gramos.
- **Comida habitual o receta**: conjunto de ingredientes que se reutiliza. Las recetas llegan en la etapa 3.
- **Plan**: lo que se piensa comer, por día y momento. Es una comida habitual, o un nombre a ojo.
- **Registro**: lo que se comió. Guarda una copia de sus nutrientes.
- **Estimación rápida**: comida de afuera, con nombre, tamaño y calorías opcionales. Lo que no se sabe queda sin dato.
- **Evento**: una cita, reunión o entrenamiento, con criterios propios («liviano», «sin ajo») y un «¿cómo salió?» posterior.
- **Sensación**: valor de 1 a 5 ligado a un día o a un evento. Tres grupos: energía y cansancio, digestión y cuerpo, deseo y
  respuesta sexual. En una cita o un evento íntimo se suma la calidad del encuentro.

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
| `claves_ia` | La clave de cada persona para un proveedor de IA, cifrada, y sus últimos 4 caracteres | IA |
| `modelos_ia` | Los modelos que cargó cada persona, cuál es el predeterminado y cuándo se probó | IA |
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
base. Si cambia el texto, una migración sube `consentimiento_version_vigente()` y todos tienen que aceptar de nuevo. Hoy es la 2:
cuenta qué se le manda al proveedor de IA.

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
| `elegir_modelo_ia(id)` | Deja ese modelo propio como único predeterminado. `no_existe` si no es de la persona |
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

Las pruebas están en `supabase/tests/` y `tests/integracion/`, y se corren con `INTEGRACION=1 npx vitest run tests/integracion`, con la base compartida
de `guarnold-id` prendida.

## Carga por texto con IA

La persona escribe qué comió, un modelo lo relaciona con el catálogo y ella confirma antes de guardar. Cada una usa su propia clave
de OpenRouter, Gemini, Claude o Grok: no hay una clave del dueño ni de respaldo.

| Edge function | Recibe | Devuelve |
|---|---|---|
| `guardar-clave-ia` | `{proveedor, clave}` | `{proveedor, pista}` |
| `probar-modelo-ia` | `{id}` de `modelos_ia` | `{ok: true}`, y marca `probado_en` |
| `interpretar-comida` | `{texto, modelo_id?}`; sin `modelo_id`, el predeterminado. La app manda siempre el que muestra | `{items: [{texto, alimento_id, porcion_id, cantidad, gramos}], modelo}` |

- **Qué sale de la app**: lo escrito y el catálogo común, con nombre, estado y porciones. Nada más de la persona. A OpenRouter se le
  pide usar solo proveedores que no guardan lo que reciben; con los otros tres depende de la cuenta de cada persona. xAI (Grok)
  conserva una copia de auditoría 30 días.
- **Qué puede contestar el modelo**: números de una lista. Lo que no valida queda sin alimento. Los nutrientes que mande se
  descartan, y tampoco se muestra texto suyo: `texto` son palabras de la persona o, si el modelo no las citó bien, el nombre del
  alimento o el texto entero.
- **`cantidad`** son porciones, de 0 a 500. **`gramos`** es el total de la cosa, hasta 10.000, y solo si se escribió un
  peso o un volumen: 1 ml cuenta como 1 g. Hasta 20 ítems; si llegan 20, la app avisa que puede faltar algo. Sin porción dicha,
  una cantidad mayor que 20 no se toma como porciones: queda la de siempre, a revisar.
- **Permisos**: las functions usan el pase de la persona, sin `service_role`. Antes de nada llaman a `exigir_escritura()`: sin
  acceso, segundo paso o consentimiento no se manda nada.
- **Claves**: AES-GCM con `ANTOJO_CLAVE_MAESTRA_IA`, atadas a la cuenta y al proveedor. La fila de otra persona no se puede descifrar.
- **Errores**: `{error, code}`, con `error` para mostrar. `code` es un `LLMErrorKind` o uno de `SIN_CLAVE`, `SIN_MODELO`,
  `TEXTO_INVALIDO`, `SIN_SESION`, `SIN_ACCESO`, `SIN_CONSENTIMIENTO`, `RESPUESTA_INVALIDA`, `CLAVE_ILEGIBLE` y `ERROR_INTERNO`. Si el
  modelo pasa los 60 segundos es `network`; `canceled` es solo cuando cancela la persona.
- **El texto** queda solo en la memoria de la página hasta registrarlo o descartarlo, también al ir a Ajustes y volver.
- **Logs**: el código del error y el status. Nunca lo escrito, una clave ni lo que contestó el proveedor.

La lógica está en `supabase/functions/`, sin nada de Deno fuera de `index.ts` y `_shared/entorno.ts`. `npx vitest run
tests/unit/functions` la prueba y `npm run verificar:edge` controla los tipos. La base compartida no publica estas functions: la
integración y los E2E corren esa misma lógica contra la base local, con un proveedor de mentira (`tests/apoyo/functions-de-ia.ts`).

## Reglas

- **«Comido» se deduce de que exista un registro.** En el plan solo se guarda «salteado»: el mismo hecho no va en dos lugares.
- **Un nutriente sin dato queda vacío, nunca en cero**, y el total se marca como parcial.
- **El día corta a las 04:00**: una comida a las 03:59 es del día anterior.
- **Solo los días marcados como completos entran en promedios.** Sin esa marca, «no comí» y «no anoté» se confunden.
- **Una comida planificada sin respuesta queda «sin registrar»**: no suma ni cuenta como salteada.

## Datos nutricionales

- **Fuente**: USDA FoodData Central (SR Legacy y FNDDS), dominio público (CC0), y etiquetas publicadas por las marcas para 16
  productos argentinos. Se carga con un script y no se importa entero.
- **Qué alimentos**: unos 300, elegidos con la encuesta argentina ENNyS 2 (CC BY 4.0, requiere atribución).
- **Descartadas**: ARGENFOODS (solo uso no comercial), BEDCA y las API pagas. Open Food Facts (ODbL) queda para el código de
  barras, en una tabla aparte y con atribución. SARA 2 no declara licencia.
- En el catálogo, «revisado» quiere decir que pasó el control de una IA y de reglas fijas: ninguna persona lo miró. Los dudosos quedan
  «sin revisar». El método está en [catalogo.md](catalogo.md).

## Privacidad

- Sin cifrado de campos, por decisión del owner: quien administra la base puede leer todo. La app lo dice y pide consentimiento
  antes de que un invitado cargue algo. La excepción son las claves de IA, que van cifradas.
- Cada persona ve solo lo suyo, puede exportarlo y borrarlo de verdad.
- La carga por texto es opcional. Solo si se usa, lo que se escribe ahí se manda al proveedor de IA que cada persona configuró, con
  su clave. Antojo no guarda ese texto. La exportación lleva los modelos y de qué proveedores hay clave, nunca la clave.
- Sin analítica de terceros.
