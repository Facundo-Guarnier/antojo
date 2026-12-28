# Catálogo de alimentos

319 alimentos con valores por 100 g y 476 porciones caseras. 293 figuran como «revisado» y 26 como «sin revisar». Los 30 del
piloto están incluidos y conservan su identificador.

**«Revisado» no quiere decir que lo miró una persona.** Quiere decir que pasó el control de una segunda IA y las reglas fijas.
Hasta ahora ninguna persona revisó el catálogo ni pesó una porción.

## Fuentes y atribución

**Valores: USDA FoodData Central**, dominio público (CC0 1.0). Cita pedida por la fuente: U.S. Department of Agriculture,
Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.

| Base                         | Archivo                                            | Alimentos | Origen en la tabla |
| ---------------------------- | -------------------------------------------------- | --------- | ------------------ |
| SR Legacy (2018-04)          | `FoodData_Central_sr_legacy_food_json_2018-04.zip` | 265       | `usda_sr`          |
| FNDDS 2021-2023 (2024-10-31) | `FoodData_Central_survey_food_json_2024-10-31.zip` | 54        | `usda_fndds`       |

El volcado no se versiona. `tools/catalogo/valores.json` guarda lo extraído y el SHA-256 de cada JSON leído.

**Frecuencia de consumo: ENNyS 2**, CC BY 4.0. Se usó para pesar algunas dudas y ver qué falta, no para los valores. Las
«veces» son recordatorios de 24 h con ese alimento, sobre 26.028, sin ponderar y de todas las edades.
Atribución (redacción propia, no se buscó una cita oficial): Fuente: Ministerio de Salud de la Nación (Argentina). Base de
datos de la 2° Encuesta Nacional de Nutrición y Salud (ENNyS2) 2018-2019. datos.salud.gob.ar. CC BY 4.0. Frecuencias
calculadas a partir de la base de alimentos, bebidas y suplementos.

**Comparación con productos argentinos:** Open Food Facts, FatSecret y Fitia (datos cargados por usuarios), fichas de Uruguay y
algunas páginas de marcas. Sirvieron para elegir la equivalencia o la porción; no se vieron envases.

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
4. **Una persona mira los dudosos.** Van como `"revision": "sin_revisar"` con su `duda`, y la app los muestra «sin revisar».

Un nutriente sin dato queda `NULL`, nunca 0. Hay 5, todos de fibra: fideos frescos (crudos y cocidos), bizcochuelo, langostinos
y aceto balsámico. El alcohol no se guarda: está dentro de las kcal. La equivalencia de cada alimento está en el campo `nota`.

## Dudosos para decidir

| Alimento                                  | Qué se usó (kcal por 100 g)           | Por qué se duda                                                       | Opciones                                                                                |
| ----------------------------------------- | ------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Jugo en polvo, preparado                  | Bebida en polvo con azúcar (25)       | Bases de terceros dan 4 a 11. Muy frecuente: 4.713 veces              | Cargar la etiqueta; usar 2710567 (10); dejarlo                                          |
| Mate o infusión de hierbas                | Té de hierbas (1)                     | USDA no tiene yerba mate; no estima minerales ni cafeína              | Dejarlo; buscar una fuente argentina                                                    |
| Zapallo, hervido                          | Pumpkin (20)                          | Muy aguado frente al anco o el cabutiá. 3.266 veces                   | Hubbard 169297 (30); anco 168474 (39, sin fibra); dejarlo                               |
| Queso cremoso                             | Mozzarella de leche entera (299)      | USDA no tiene queso cremoso                                           | Cargar la etiqueta; queso fresco 172223 (299, más sodio); dejarlo                       |
| Milanesa de carne, frita                  | Ternera empanada, en sartén (238)     | La frita en mucho aceite tiene más grasa                              | Country fried steak 2705842 (306); armarla como receta; dejarla                         |
| Asado de tira, crudo                      | Short ribs con grasa (390)            | 36 % de grasa puede ser alto para el corte argentino                  | Chuck short ribs 170826 (235); dejarlo                                                  |
| Asado de tira, cocido                     | Short ribs braseado (471)             | 42 % de grasa y no es a la parrilla                                   | Chuck short ribs 171223 (317); dejarlo                                                  |
| Vacío, crudo                              | Flank desgrasado (165)                | Las fuentes argentinas no coinciden en si es graso                    | Dejarlo como vacío limpio; buscar un corte con grasa                                    |
| Vacío, a la parrilla                      | Flank desgrasado (192)                | Vale para un vacío muy limpio                                         | Igual que el crudo                                                                      |
| Paleta vacuna (roast beef), cruda         | Arm pot roast con grasa (244)         | Junta dos cortes distintos                                            | Solo magro 174051 (132); separar los cortes; dejarla                                    |
| Paleta vacuna (roast beef), a la cacerola | Arm pot roast con grasa (302)         | Igual que la cruda                                                    | Solo magro 170615 (212); separar los cortes; dejarla                                    |
| Tarta de espinaca                         | Quiche (299)                          | 23,5 % de grasa; una casera puede tener mucho menos                   | Armarla como receta; llamarla quiche                                                    |
| Tarta de jamón y queso                    | Quiche con carne, ave o pescado (387) | 743 kcal por porción y no es solo jamón                               | Armarla como receta; sacarla                                                            |
| Sándwich de lomito                        | Steak sandwich (249)                  | 115 g es chico y faltan jamón, queso, huevo y mayonesa                | Llamarlo «Sándwich de bife»; armarlo como receta                                        |
| Ñoquis de papa                            | Gnocchi de encuesta (135)             | Ya trae manteca y leche: con salsa, la grasa se cuenta dos veces      | Dejarlo con el aviso; armarlo como receta                                               |
| Sushi surtido                             | Sushi sin especificar (94)            | Es el valor del California roll; con salmón, palta y queso da más     | Llamarlo California roll; cargar otra fuente                                            |
| Arvejas en lata, escurridas               | Arveja fresca enlatada (68)           | Dos latas argentinas dan 92 y 113                                     | Arveja seca hervida 172429 (118, sin sal); cargar la etiqueta; dejarlas                 |
| Palitos salados                           | Palito de trigo con sésamo (541)      | Los dos controles no coinciden; tiene el doble de sodio que un rótulo | Pretzel 2708249 (384, casi sin grasa); cargar la etiqueta; dejarlos                     |
| Masa de hojaldre, cruda                   | Hojaldre congelado (551)              | Las tapas hojaldradas argentinas dan 257 a 317                        | Cargar la etiqueta; sacarla                                                             |
| Galletitas tipo María                     | Marie biscuit (406)                   | Calcio y hierro en 0, poco creíble                                    | Animal crackers 168014 (446); aceptar los ceros; pasarlos a `NULL` pide una regla nueva |
| Bola de fraile                            | Dona glaseada (421)                   | No es azucarada ni rellena                                            | Llamarla «Dona glaseada»; rellena con jalea 172759 (340); dejarla                       |
| Mayonesa light                            | Mayonesa light de EE. UU. (238)       | Parece alta: una marca argentina figura con 183                       | Cargar la etiqueta; 171444 (158); dejarla                                               |
| Gaseosa lima limón                        | Lemon-lime con azúcar (41)            | Sprite declara unas 30 en la Argentina                                | Cargar la etiqueta; dejarla sin los sinónimos de marca                                  |
| Agua saborizada                           | Agua con sabor (18)                   | Va de 19 a 36 cada 100 ml según marca y sabor                         | Separar común y reducida con etiquetas; dejarla sin los sinónimos de marca              |
| Café con leche                            | Receta de encuesta (40)               | Parece incluir azúcar, que acá se carga aparte                        | Latte 2710386, sin azúcar y con más leche; armarlo como receta                          |
| Tofu firme, crudo                         | Tofu con sulfato de calcio (144)      | Más proteína y calcio que los firmes de marca de EE. UU.              | House Foods 173788; cargar una etiqueta argentina                                       |

Para cerrar una duda se cambia `alimentos.json` (`"revision": "revisado"` y sin `duda`) y se regenera. **Cambiar el nombre o el
`fdc_id` crea otra fila y deja la anterior:** si el catálogo ya se publicó, la vieja se archiva en una migración.

## Qué falta

- **Frecuentes en ENNyS 2 y ausentes:** yogur entero saborizado (2.290 veces) y bebible (2.158), pan criollo o semita (2.222),
  bizcochos de grasa (1.927), masa de tarta o empanadas (1.822), prepizza (1.014), grasa vacuna (878), queso cuartirolo (671) y
  alfajor de chocolate (650). La masa de tarta se sacó: la de USDA tiene 445 kcal y las criollas 271 a 304.
- **Sin equivalente:** queso crema light argentino. El «entero» usa el bajo en grasa de EE. UU., que es el que se le parece.
- **156 porciones no salen de USDA para ese alimento:** la mayoría son estimaciones sin pesar. Las más inciertas son el pan
  árabe, la barra de cereal, la factura, el muslo y la pata de pollo crudos.
- **Enriquecimiento:** el hierro de harinas, cereales y galletitas sigue la norma de EE. UU., no la ley 25.630.

## Cómo se reproduce

Descargar los dos zip de `https://fdc.nal.usda.gov/fdc-datasets/` y descomprimirlos en una carpeta nueva fuera del repo.

```bash
node tools/catalogo/traer-valores.mjs <carpeta>              # escribe valores.json
node tools/catalogo/generar-sql.mjs                          # aplica las reglas y escribe el SQL
python -I tools/catalogo/verificar-fuente.py <carpeta>       # compara el SQL con la descarga
npx vitest run tools/catalogo
node tools/scripts/probar-borrador.mjs catalogo_ampliado     # lo aplica en una base descartable
```

La migración es `supabase/migrations/20261228162234_catalogo_ampliado.sql` y el generador escribe el próximo borrador en
`supabase/migrations-draft/catalogo_ampliado.sql`; la del piloto es
`supabase/migrations/20261226172941_catalogo_piloto.sql`. Se puede correr más de una vez e identifica cada alimento por origen,
código y nombre. No borra porciones quitadas del JSON. La revisión que declara el JSON se aplica si cambiaron los nutrientes o si
la fila estaba «sin revisar»; una marcada «revisado» en la base no baja sola mientras sus nutrientes no cambien.

## Controles del 2026-12-28

- Contra la fuente: 319 filas y 2.552 valores, sin diferencias.
- En una base descartable: 319 alimentos (26 sin revisar) y 476 porciones; la segunda corrida no tocó ninguna fila.
- Arroz blanco cocido, 150 g: 195 kcal.
