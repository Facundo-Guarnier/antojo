# Catálogo de alimentos

326 alimentos con valores por 100 g y 490 porciones caseras. 311 figuran como «revisado» y 15 como «sin revisar». Otros 24, que
venían del catálogo anterior, quedan archivados en la base.

**«Revisado» no quiere decir que lo miró una persona.** En los de USDA quiere decir que pasó el control de una segunda IA y las
reglas fijas. En los de etiqueta, que una IA leyó la página de la marca, otra la volvió a abrir y comparó cada número, y la
cuenta cierra. No quiere decir que todas las marcas sean iguales: es el valor de un producto.
Hasta ahora ninguna persona revisó el catálogo ni pesó una porción.

## Fuentes y atribución

**Valores: USDA FoodData Central**, dominio público (CC0 1.0). Cita pedida por la fuente: U.S. Department of Agriculture,
Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.

| Base                         | Archivo                                            | Alimentos | Origen en la tabla |
| ---------------------------- | -------------------------------------------------- | --------- | ------------------ |
| SR Legacy (2018-04)          | `FoodData_Central_sr_legacy_food_json_2018-04.zip` | 261       | `usda_sr`          |
| FNDDS 2021-2023 (2024-10-31) | `FoodData_Central_survey_food_json_2024-10-31.zip` | 49        | `usda_fndds`       |

El volcado no se versiona. `tools/catalogo/valores.json` guarda lo extraído y el SHA-256 de cada JSON leído.

**Etiquetas publicadas: 16 alimentos** (`etiqueta`). Los números salen de la página de la propia marca argentina; se copiaron solo
los números. La dirección, la fecha de lectura y la porción declarada están en el campo `etiqueta` de `alimentos.json`.

- Valor por 100 g = declarado × 100 ÷ porción, con un decimal. La etiqueta ya viene redondeada: en una porción chica el error
  crece (0,5 g en 25 g son 2 g cada 100). Si la página trae la columna de 100 g, se usa esa cuando es la más precisa.
- Lo que la etiqueta no dice queda `NULL`; casi ninguna declara calcio ni hierro. «No aporta cantidades significativas de…» es una
  declaración y se carga como 0, en `sin_cantidad_significativa`.
- En las bebidas, 1 ml cuenta como 1 g.
- Es el producto de una marca y las otras pueden diferir bastante: otra prepizza declara 305 kcal contra 228, y los
  bizcochos de grasa más conocidos tienen 29,6 % de grasa contra 36,7 %. Está en la `nota` de cada uno. Las páginas cambian; para volver a mirarlas, `verificar-fuente.py`
  lista las direcciones.

**Frecuencia de consumo: ENNyS 2**, CC BY 4.0. Se usó para pesar algunas dudas y ver qué falta, no para los valores. Las
«veces» son recordatorios de 24 h con ese alimento, sobre 26.028, sin ponderar y de todas las edades.
Atribución (redacción propia, no se buscó una cita oficial): Fuente: Ministerio de Salud de la Nación (Argentina). Base de
datos de la 2° Encuesta Nacional de Nutrición y Salud (ENNyS2) 2018-2019. datos.salud.gob.ar. CC BY 4.0. Frecuencias
calculadas a partir de la base de alimentos, bebidas y suplementos.

**Comparación con productos argentinos:** Open Food Facts, FatSecret y Fitia (datos cargados por usuarios), fichas de Uruguay y
algunas páginas de marcas. Sirvieron para elegir la equivalencia o la porción, nunca como fuente de un valor; no se vieron envases.

## Cómo se revisa

1. **Una IA propone** la equivalencia en USDA, el nombre, los sinónimos y las porciones.
2. **Otra IA controla** cada fila: correcta, corregida, dudosa o fuera. Los 30 del piloto los propuso una sesión y los revisó
   otra, con el mismo criterio.
3. **Reglas fijas** (`tools/catalogo/reglas.mjs`): si algo no cumple, el SQL no se genera.
   - Energía a menos de 15 % de Atwater (4/4/9 y 7 del alcohol), o una excepción con motivo en `excepcion_atwater`. Hay 32:
     verduras, choclo, salvado, limón, vinagres y bebidas de casi cero kcal.
   - Proteínas, carbohidratos y grasas suman 101 g como máximo.
   - Nombre único sin contar mayúsculas ni tildes. Ningún sinónimo es el nombre de otro alimento.
   - Una sola porción predeterminada; cada porción pesa entre 1 y 1000 g.
   - Los topes de la base.
   - Una etiqueta lleva dirección, fecha, porción y los ocho nutrientes escritos, aunque sean `null`.
4. **Una persona mira los dudosos.** Van como `"revision": "sin_revisar"` con su `duda`, y la app los muestra «sin revisar».

Un nutriente sin dato queda `NULL`, nunca 0. Hay 36: 31 son de etiquetas (calcio, hierro y el sodio de la gaseosa lima limón) y 5
son de fibra en filas de USDA (fideos frescos, crudos y cocidos; bizcochuelo; langostinos; aceto balsámico). El alcohol no se guarda: está dentro de las kcal. La equivalencia de cada alimento está en el campo `nota`.

## Dudosos que quedan

Siguen «sin revisar» porque no hay una fuente argentina que cierre la duda. El texto completo está en el campo `duda`.

| Alimento                                       | Qué se usó (kcal por 100 g)           | Por qué se duda                                         |
| ---------------------------------------------- | ------------------------------------- | ------------------------------------------------------- |
| Milanesa de carne, frita                       | Ternera empanada, en sartén (238)     | Frita en mucho aceite tiene más grasa                   |
| Mate o infusión de hierbas                     | Té de hierbas (1)                     | USDA no tiene yerba mate                                |
| Zapallo, hervido                               | Hubbard (30)                          | El anco da cerca de 40; el cabutiá puede tener más      |
| Asado de tira, crudo y cocido                  | Chuck short ribs (235 y 305)          | No hay valor argentino por corte; el cocido es braseado |
| Vacío desgrasado, crudo y a la parrilla        | Flank desgrasado (155 y 192)          | Con su grasa suma bastante más                          |
| Paleta vacuna sin grasa, cruda y a la cacerola | Arm pot roast, solo magro (132 y 214) | Con la grasa a la vista da 244 y 302                    |
| Quiche de espinaca                             | Spinach quiche (299)                  | No sirve para una tarta de verdura casera               |
| Sándwich de bife                               | Steak sandwich (249)                  | No sirve para un lomito completo                        |
| Galletitas dulces simples                      | Animal crackers y tea biscuits (446)  | Falta la etiqueta de una tipo María argentina           |
| Bola de fraile rellena                         | Dona con levadura y jalea (340)       | Con dulce de leche o crema pastelera cambia             |
| Café con leche, sin azúcar                     | Latte (43)                            | La proporción de leche cambia mucho                     |
| Tofu firme, crudo                              | Tofu firme de marca de EE. UU. (85)   | Falta una etiqueta argentina                            |

Para cerrar una duda se cambia `alimentos.json` (`"revision": "revisado"` y sin `duda`) y se regenera. **Cambiar el nombre, el
`fdc_id` o el código de una etiqueta crea otra fila:** la migración archiva sola la anterior.

## Cambios del 2026-12-28

Los 26 que estaban en duda, más lo que faltaba. Kcal por 100 g.

| Antes                                     | Después                                                                                                                                                                                   | Motivo                                                                                |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Jugo en polvo, preparado (25)             | Igual, con etiqueta (7)                                                                                                                                                                   | El de USDA lleva solo azúcar; este es de los rotulados «bajas calorías»               |
| Queso cremoso, mozzarella (299)           | Igual, con etiqueta (303,3)                                                                                                                                                               | Resuelto. También se encuentra como «cuartirolo»                                      |
| Arvejas en lata, frescas (68)             | Igual, con etiqueta de secas remojadas (116,9)                                                                                                                                            | Resuelto: son las que se venden como arvejas comunes                                  |
| Palitos salados, con sésamo (541)         | Igual, con etiqueta (552)                                                                                                                                                                 | Resuelto: el sodio baja de 1.490 a 840 mg                                             |
| Mayonesa light de EE. UU. (238)           | Igual, con etiqueta (218)                                                                                                                                                                 | Resuelto                                                                              |
| Gaseosa lima limón de EE. UU. (41)        | Igual, con etiqueta (29,5)                                                                                                                                                                | Resuelto. El sodio queda sin dato: la página lo trae mal                              |
| Agua saborizada (18)                      | Agua saborizada (35) y Agua saborizada, bajas calorías (17,5)                                                                                                                             | Son dos productos distintos; las dos con etiqueta                                     |
| Ñoquis de papa, cocidos (135)             | Ñoquis de papa, crudos, con etiqueta (169)                                                                                                                                                | La receta de USDA traía manteca y leche, que se contaban dos veces                    |
| Sushi surtido (94)                        | Sushi, roll California (94)                                                                                                                                                               | Era el valor de ese roll; ahora la fila de USDA es la suya. Resuelto                  |
| Bola de fraile (421)                      | Dona glaseada (421) y Bola de fraile rellena (340)                                                                                                                                        | Era una dona glaseada. La rellena sigue en duda                                       |
| Tarta de espinaca (299)                   | Quiche de espinaca (299)                                                                                                                                                                  | Es un quiche; el nombre engañaba                                                      |
| Tarta de jamón y queso (387)              | Afuera                                                                                                                                                                                    | Era un quiche con carne, ave o pescado                                                |
| Masa de hojaldre, cruda (551)             | Afuera; está Tapa de tarta, cruda                                                                                                                                                         | El doble de energía que una tapa hojaldrada argentina                                 |
| Sándwich de lomito (249)                  | Sándwich de bife (249)                                                                                                                                                                    | No tiene jamón, queso, huevo ni mayonesa                                              |
| Asado de tira, crudo (390) y cocido (471) | Igual, con otro corte (235 y 305)                                                                                                                                                         | 36 % de grasa es mucho para el corte argentino                                        |
| Vacío, crudo (165) y a la parrilla (192)  | Vacío desgrasado (155 y 192)                                                                                                                                                              | El nombre no avisaba que va sin grasa. El crudo pasa a la misma calidad que el cocido |
| Paleta vacuna (roast beef), 244 y 302     | Paleta vacuna sin grasa, 132 y 214                                                                                                                                                        | Eran dos cortes en un nombre; queda la paleta, solo magra                             |
| Zapallo, hervido, pumpkin (20)            | Igual, hubbard (30)                                                                                                                                                                       | El pumpkin es mucho más aguado                                                        |
| Galletitas tipo María (406)               | Galletitas dulces simples (446)                                                                                                                                                           | La fila anterior traía calcio y hierro en 0                                           |
| Café con leche, con azúcar (40)           | Café con leche, sin azúcar (43)                                                                                                                                                           | El azúcar se carga aparte                                                             |
| Tofu firme (144)                          | Igual, de marca (85)                                                                                                                                                                      | Tres tofus firmes de marca coinciden en 80 a 85                                       |
| Milanesa de carne, frita; Mate            | Sin cambios                                                                                                                                                                               | No hay una opción mejor                                                               |
| No estaban                                | Yogur entero saborizado (102,4), yogur bebible saborizado (65,5), bizcochos de grasa (566,7), tapa de tarta (263,3), tapa de empanada (271,4), prepizza (228), alfajor de chocolate (429) | Etiquetas publicadas                                                                  |

## Cómo se compra

Para la lista de compras, `tools/catalogo/compras.json` le pone a cada uno de los 326 su `rubro` y, cuando corresponde, cómo se
compra. El factor es gramos a comprar por gramo del alimento.

- **49 salen de otro alimento del catálogo** (`de`): el arroz cocido, del crudo (0,38); el huevo duro, del huevo. El descarte del
  destino (cáscara, hueso) lo suma la base con el factor de ese destino: no va dos veces.
- **102 llevan nombre de compra** (`nombre`): «Arroz blanco» en vez de «Arroz blanco, crudo», o el factor por descarte.
- **Cocidos:** 61 de 68 tienen equivalencia. Sin ella quedan los dos ravioles, el panqueque, los dos purés, las papas fritas
  caseras y el zapallo anco al horno: la app avisa que el peso es ya cocido.
- **No se compra:** agua, café, mate y té ya preparados.

De dónde sale cada factor (`fuente`, con su dirección en `compras.json`):

| `fuente`              | Qué es                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `proteina`            | Proteína del cocido sobre la del crudo (USDA). Si el crudo no está en el catálogo, se toma de SR28 con su descarte |
| `rendimiento`         | USDA Table of Cooking Yields for Meat and Poultry (panceta y mondongo)                                             |
| `rendimiento_vegetal` | Peso cocido sobre crudo medido por Bognár (2002): papa, batata, zanahoria, zapallo, zapallito, berenjena y arvejas |
| `descarte`            | Campo Refuse de SR28: comprado sobre comestible                                                                    |
| `peso`                | Pesos de SR28 (jugo por fruta, clara por huevo)                                                                    |
| `etiqueta`            | Gramos de polvo sobre gramos preparados, según la tabla de la marca                                                |
| `nombre`              | Solo cambia el nombre; factor 1                                                                                    |

**Control del 2027-01-01:** otra IA recalculó todos los factores contra SR28, Cooking Yields y Bognár. Los hervidos salían de la
proteína y daban verduras que ganaban peso (papa 0,83, zanahoria 0,82): ahora usan el rendimiento medido. También cambiaron las
arvejas (congeladas, no en vaina), la tostada, el café con leche (se compra leche) y algunos nombres y rubros.

No se consultaron USDA Food Yields (AH-102) ni Food Buying Guide: sus páginas no respondieron.

Reglas fijas (`reglas.mjs`): todos con rubro, de los del CHECK de la base; sin cadenas; rango de factor según el tipo; y si el
factor se aparta más de 25 % de la relación de proteína, lleva `motivo` escrito.

**Dudosos (campo `duda`, 19):** verduras sin su propio dato de rendimiento (batata, zapallito, berenjena) o con pocas mediciones
(zapallo); acelga y espinaca si se exprimen; remolacha sin hojas; cortes que en Argentina se compran distinto (vacío, lomo, paleta,
muslo y pata de pollo, palta); langostinos, polenta, revueltos, jugo de limón, café con leche y jugo en polvo. Ninguno se pesó acá.

**Jugos en polvo preparados.** El común sale como «Jugo en polvo, sobre» con factor 0,02: la etiqueta de Arcor de la que salen sus
valores da, por 100 g de polvo y por vaso preparado, 4 g de polvo cada 200 g. El light sigue con el peso preparado: sus valores
son de USDA y no se encontró de una marca el peso del sobre junto con lo que rinde. La tienda de Arcor publica sobres de 7 y
15 g sin los litros, y uno de 13 g para 2 litros, que daría 0,0065, por debajo del mínimo de la base (0,01). Las páginas de
Clight y Tang no mostraron el dato.

```bash
node tools/catalogo/generar-compras.mjs    # aplica las reglas y escribe supabase/migrations-draft/catalogo_compras.sql
node tools/scripts/probar-borrador.mjs antojo_cocina --sql supabase/migrations-draft/catalogo_compras.sql
```

El SQL actualiza por id solo el catálogo común, se puede correr más de una vez y va después de `antojo_cocina`. Un alimento
nuevo en `alimentos.json` necesita su renglón en `compras.json`, o el test falla. Las filas archivadas quedan sin rubro.

## Qué falta

- **Pan criollo o semita** (2.222 veces en ENNyS 2): no se encontró una página de marca que se pueda leer con sus valores. La única,
  de una panificadora, ya no abre.
- **Grasa vacuna** (878 veces): no se buscó.
- **Sin equivalente:** queso crema light argentino. El «entero» usa el bajo en grasa de EE. UU., que es el que se le parece.
- **151 porciones de alimentos de USDA no salen de USDA:** la mayoría son estimaciones sin pesar. Las más inciertas son el pan
  árabe, la barra de cereal, la factura, el muslo y la pata de pollo crudos.
- **Enriquecimiento:** el hierro de harinas, cereales y galletitas sigue la norma de EE. UU., no la ley 25.630.

## Cómo se reproduce

Descargar los dos zip de `https://fdc.nal.usda.gov/fdc-datasets/` y descomprimirlos en una carpeta nueva fuera del repo.

```bash
node tools/catalogo/traer-valores.mjs <carpeta>              # escribe valores.json
node tools/catalogo/generar-sql.mjs                          # aplica las reglas y escribe el SQL
python -I tools/catalogo/verificar-fuente.py <carpeta>       # compara el SQL con la descarga y lista las etiquetas
npx vitest run tools/catalogo
node tools/scripts/probar-borrador.mjs catalogo_corregido    # lo aplica en una base descartable
```

La versión vigente es `supabase/migrations/20261228174334_catalogo_corregido.sql`. Para cambiarla, el generador escribe un borrador
en `supabase/migrations-draft/`, que se promueve con otro nombre (`RUTA_SQL`, en `generar-sql.mjs`). Las migraciones anteriores son
`20261226172941_catalogo_piloto.sql` y `20261228162234_catalogo_ampliado.sql`. Se puede correr más de una vez, con o sin las
anteriores, e identifica cada alimento por origen, código y nombre.

- **Bajas:** una fila del catálogo común que ya no está en el JSON se archiva (`archivado_en`), no se borra: puede estar en una
  comida habitual o en un registro. Si vuelve al JSON, se recupera. No toca los alimentos de las personas.
- **Porciones:** no borra las quitadas del JSON.
- **Revisión:** se aplica la del JSON si cambiaron los nutrientes o si la fila estaba «sin revisar»; una marcada «revisado» en la
  base no baja sola mientras sus nutrientes no cambien.

## Controles del 2026-12-28

- Contra la fuente: 310 filas de USDA y 2.480 valores, sin diferencias. Las 16 de etiqueta coinciden con lo anotado en el JSON.
- Segundo control de las etiquetas: otra IA volvió a abrir las 15 páginas y comparó los números uno por uno, sin diferencias.
  Las tablas del queso cremoso y de los dos yogures son imágenes y se leyeron a la vista.
- En una base descartable, sobre el piloto y el ampliado: 326 alimentos vigentes (15 sin revisar), 24 archivados y 490 porciones
  vigentes. La segunda corrida no tocó ninguna fila. Sobre un catálogo vacío: 326 y 490, sin archivados.
- Arroz blanco cocido, 150 g: 195 kcal.
