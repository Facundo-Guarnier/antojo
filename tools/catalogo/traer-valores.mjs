/**
 * Extrae de la descarga oficial de FoodData Central los valores de los alimentos de `alimentos.json`.
 * Los que salen de una etiqueta traen sus valores en el propio `alimentos.json` y acá se saltean.
 * Uso: node tools/catalogo/traer-valores.mjs <carpeta con los dos JSON descomprimidos>
 */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const BASES = {
  sr_legacy: {
    archivo: 'FoodData_Central_sr_legacy_food_json_2018-04.json',
    clave: 'SRLegacyFoods',
  },
  fndds: { archivo: 'surveyDownload.json', clave: 'SurveyFoods' },
}

export const NUTRIENTES = {
  kcal: { numero: '208', unidad: 'kcal' },
  proteinas_g: { numero: '203', unidad: 'g' },
  carbohidratos_g: { numero: '205', unidad: 'g' },
  grasas_g: { numero: '204', unidad: 'g' },
  fibra_g: { numero: '291', unidad: 'g' },
  sodio_mg: { numero: '307', unidad: 'mg' },
  calcio_mg: { numero: '301', unidad: 'mg' },
  hierro_mg: { numero: '303', unidad: 'mg' },
}

const ALCOHOL = '221'

function leerCantidad(alimento, numero, unidad) {
  const dato = alimento.foodNutrients.find((n) => n.nutrient.number === numero)
  if (!dato || typeof dato.amount !== 'number') return null
  if (unidad && dato.nutrient.unitName.toLowerCase() !== unidad) {
    throw new Error(
      `${alimento.fdcId}: el nutriente ${numero} viene en ${dato.nutrient.unitName}`,
    )
  }
  return dato.amount
}

function buscarGramos(alimento, porcion) {
  const cantidad = porcion.cantidad_usda ?? 1
  const hallada = (alimento.foodPortions ?? []).find((p) =>
    p.portionDescription
      ? p.portionDescription === porcion.usda && cantidad === 1
      : p.modifier === porcion.usda && p.amount === cantidad,
  )
  if (!hallada) {
    throw new Error(`${alimento.fdcId}: no existe la porción "${porcion.usda}" (x${cantidad})`)
  }
  return hallada.gramWeight
}

export function extraerValores(seleccion, porFdcId) {
  return seleccion.map((item) => {
    const alimento = porFdcId.get(`${item.base}:${item.fdc_id}`)
    if (!alimento) throw new Error(`${item.fdc_id}: no está en ${item.base}`)
    if (alimento.description !== item.descripcion_usda) {
      throw new Error(`${item.fdc_id}: la descripción es "${alimento.description}"`)
    }
    return {
      fdc_id: item.fdc_id,
      base: item.base,
      nutrientes: Object.fromEntries(
        Object.entries(NUTRIENTES).map(([columna, { numero, unidad }]) => [
          columna,
          leerCantidad(alimento, numero, unidad),
        ]),
      ),
      alcohol_g: leerCantidad(alimento, ALCOHOL, 'g'),
      porciones_usda: Object.fromEntries(
        item.porciones.filter((p) => p.usda).map((p) => [p.nombre, buscarGramos(alimento, p)]),
      ),
    }
  })
}

function principal(carpeta) {
  const aqui = import.meta.dirname
  const seleccion = JSON.parse(readFileSync(path.join(aqui, 'alimentos.json'), 'utf8')).filter(
    (item) => item.base in BASES
  )
  const porFdcId = new Map()
  const fuentes = {}
  for (const [base, { archivo, clave }] of Object.entries(BASES)) {
    const crudo = readFileSync(path.join(carpeta, archivo))
    fuentes[base] = { archivo, sha256: createHash('sha256').update(crudo).digest('hex') }
    for (const a of JSON.parse(crudo.toString('utf8'))[clave]) porFdcId.set(`${base}:${a.fdcId}`, a)
  }
  const salida = { fuentes, alimentos: extraerValores(seleccion, porFdcId) }
  writeFileSync(path.join(aqui, 'valores.json'), `${JSON.stringify(salida, null, 2)}\n`)
  console.log(`valores.json: ${salida.alimentos.length} alimentos`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [carpeta] = process.argv.slice(2)
  if (!carpeta) throw new Error('Falta la carpeta con los JSON de FoodData Central')
  principal(carpeta)
}
