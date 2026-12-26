# Catálogo piloto

30 alimentos frecuentes, con valores por 100 g y 50 porciones caseras. Todos entran como «sin revisar».

## Fuentes y atribución

USDA FoodData Central, dominio público (CC0 1.0). Cita pedida por la fuente: U.S. Department of Agriculture, Agricultural
Research Service. FoodData Central. fdc.nal.usda.gov.

| Base                         | Archivo                                            | Alimentos | Origen en la tabla |
| ---------------------------- | -------------------------------------------------- | --------- | ------------------ |
| SR Legacy (2018-04)          | `FoodData_Central_sr_legacy_food_json_2018-04.zip` | 26        | `usda_sr`          |
| FNDDS 2021-2023 (2024-10-31) | `FoodData_Central_survey_food_json_2024-10-31.zip` | 4         | `usda_fndds`       |

El volcado no se versiona. `tools/catalogo/valores.json` guarda lo extraído y el SHA-256 de cada JSON leído.

## Criterio

- Alimentos frecuentes en la Argentina, con par crudo y cocido en arroz, fideos y carne vacuna. La selección es de criterio:
  no se cruzó con ENNyS 2.
- Arroz sin enriquecer. Fideos enriquecidos, porque acá la harina de trigo lo está (ley 25.630). El nivel de enriquecimiento
  de EE. UU. no se comparó con el argentino.
- Un nutriente sin dato queda `NULL`. En estos 30 no falta ninguno: los ceros que hay son ceros de la fuente.
- La energía es el nutriente 1008 (número 208). El alcohol no se guarda: está dentro de las kcal de cerveza y vino.
- Cada alimento declara su `fdc_id` y la descripción exacta de USDA. Si no coinciden, la extracción falla.
- La equivalencia de cada uno está en el campo `nota` de `tools/catalogo/alimentos.json`.

## Cómo se reproduce

Descargar los dos zip de `https://fdc.nal.usda.gov/fdc-datasets/` y descomprimirlos en una carpeta nueva fuera del repo.

```bash
node tools/catalogo/traer-valores.mjs <carpeta>              # escribe valores.json
node tools/catalogo/generar-sql.mjs                          # escribe el SQL y muestra los controles
python -I tools/catalogo/verificar-fuente.py <carpeta>       # compara el SQL con la descarga
npx vitest run tools/catalogo
```

El SQL (`supabase/migrations/20261226172941_catalogo_piloto.sql`) requiere el esquema `antojo` y se puede correr más de una vez.
Identifica cada alimento por origen, código y nombre: cambiar un nombre crea otra fila y deja la anterior. Tampoco borra
porciones quitadas del JSON. Si cambian los nutrientes de un alimento ya revisado, vuelve a «sin revisar».

## Controles del 2026-12-26

- Arroz blanco cocido, 150 g: 195 kcal.
- Contra la fuente: 30 filas y 240 valores, sin diferencias ni `NULL`.
- Atwater (4/4/9 y 7 del alcohol), desvíos de más del 15 %:

| Alimento        | kcal de la fuente | kcal calculadas | Lectura                                  |
| --------------- | ----------------- | --------------- | ---------------------------------------- |
| Tomate          | 18                | 20,88           | Verdura: los factores generales exageran |
| Café solo       | 1                 | 0,66            | Redondeo sobre casi cero                 |
| Mate o infusión | 1                 | 0,8             | Redondeo sobre casi cero                 |

## Tiempo de máquina

Unos 6 minutos de sesión de un agente, desde la descarga hasta los controles. Dentro de eso: descarga (17 MB) unos 6 s,
extracción 2,3 s, generación 0,2 s y verificación 4,4 s. No se midió tiempo de revisión humana.

## Qué tendría que mirar una persona

1. **Equivalencias muy flojas:** queso cremoso (es mozzarella), mate (es un té de hierbas) y milanesa (ternera empanada de
   EE. UU.).
2. **Equivalencias aproximadas:** pan francés, fideos, carnes, galletitas de agua (sodio y hierro), empanada y pizza.
3. **Gramajes estimados por el agente, sin pesar ni fuente (19):** porción de arroz crudo 70 y plato cocido 250; porción de
   fideos secos 80 y plato cocido 220; miñón 50 y rodaja de pan 30; bife crudo 150 y cocido 110; milanesa 120; vaso de leche
   206; pote de yogur 190; porción de queso 30; pocillo 70; galletita 7; empanada 100; porción de pizza 130; lata de cerveza
   476 y vaso 250; vaso de gaseosa 208. Las otras 31 porciones salen de las porciones de USDA del mismo alimento.
4. **Que falta:** agua, lechuga, cebolla, lentejas y pollo crudos, papa cruda, dulce de leche, galletitas dulces y leche
   descremada.
