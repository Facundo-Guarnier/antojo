"""Segunda pasada: compara el SQL generado, fila por fila, con la descarga original.

No usa nada de los scripts de Node ni valores.json. De alimentos.json solo toma cuántas filas tiene que haber.
Uso: python -I tools/catalogo/verificar-fuente.py <carpeta con los JSON de FDC> [archivo.sql]
Sin archivo lee el borrador del catálogo ampliado o, si ya se promovió, su migración.
"""

import json
import pathlib
import re
import sys

NUTRIENTES = [1008, 1003, 1005, 1004, 1079, 1093, 1087, 1089]
COLUMNAS = ["kcal", "proteinas_g", "carbohidratos_g", "grasas_g", "fibra_g", "sodio_mg", "calcio_mg", "hierro_mg"]
CAMPO = re.compile(r"array\[.*?\]::text\[\]|'\{\}'::text\[\]|'(?:[^']|'')*'|[^,\s][^,]*")

raiz = pathlib.Path(__file__).resolve().parents[2]
carpeta = pathlib.Path(sys.argv[1])
if len(sys.argv) > 2:
    ruta = pathlib.Path(sys.argv[2])
else:
    ruta = raiz / "supabase/migrations-draft/catalogo_ampliado.sql"
    if not ruta.exists():
        ruta = max((raiz / "supabase/migrations").glob("*_catalogo_ampliado.sql"))
sql = ruta.read_text(encoding="utf-8")
esperadas = len(json.loads((raiz / "tools/catalogo/alimentos.json").read_text(encoding="utf-8")))

fuente = {}
for archivo, clave, origen in [
    ("FoodData_Central_sr_legacy_food_json_2018-04.json", "SRLegacyFoods", "usda_sr"),
    ("surveyDownload.json", "SurveyFoods", "usda_fndds"),
]:
    with open(carpeta / archivo, encoding="utf-8") as f:
        for alimento in json.load(f)[clave]:
            fuente[(origen, str(alimento["fdcId"]))] = {
                n["nutrient"]["id"]: n.get("amount") for n in alimento["foodNutrients"]
            }

bloque = sql.split("insert into antojo.alimentos", 1)[1].split("on conflict", 1)[0]
filas = [linea.strip().rstrip(",")[1:-1] for linea in bloque.splitlines() if linea.startswith("  ('")]

errores, comparados, nulos = [], 0, 0
for fila in filas:
    campos = CAMPO.findall(fila)
    if len(campos) != 16:
        errores.append(f"fila con {len(campos)} campos: {fila[:80]}")
        continue
    nombre = campos[2][1:-1].replace("''", "'")
    clave = (campos[13].strip("'"), campos[14].strip("'"))
    if clave not in fuente:
        errores.append(f"{nombre}: {clave} no está en la fuente")
        continue
    for columna, numero, escrito in zip(COLUMNAS, NUTRIENTES, campos[5:13]):
        original = fuente[clave].get(numero)
        leido = None if escrito == "NULL" else float(escrito)
        comparados += 1
        nulos += leido is None
        if (original is None) != (leido is None) or (original is not None and abs(original - leido) > 1e-9):
            errores.append(f"{nombre}: {columna} sql={leido} fuente={original}")

print(ruta.name)
if len(sys.argv) < 3 and len(filas) != esperadas:
    errores.append(f"hay {len(filas)} filas y alimentos.json tiene {esperadas}")

print(f"filas={len(filas)} valores_comparados={comparados} nulos={nulos} errores={len(errores)}")
for e in errores:
    print(" -", e)
sys.exit(1 if errores or not filas else 0)
