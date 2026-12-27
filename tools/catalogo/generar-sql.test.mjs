import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  armarCatalogo,
  generarSql,
  leerEntradas,
  revisarAtwater,
} from './generar-sql.mjs'
import { extraerValores } from './traer-valores.mjs'

const { seleccion, valores } = leerEntradas()
const catalogo = armarCatalogo(seleccion, valores)

const RUTA_MIGRACION = path.join(
  import.meta.dirname,
  '../../supabase/migrations/20261226172941_catalogo_piloto.sql',
)

describe('catálogo piloto', () => {
  it('tiene 30 alimentos con identificadores únicos', () => {
    expect(catalogo).toHaveLength(30)
    expect(new Set(catalogo.map((a) => a.id)).size).toBe(30)
    const porciones = catalogo.flatMap((a) => a.porciones)
    expect(new Set(porciones.map((p) => p.id)).size).toBe(porciones.length)
  })

  it('150 g de arroz cocido son 195 kcal', () => {
    const arroz = catalogo.find((a) => a.nombre === 'Arroz blanco, cocido')
    expect(arroz.nutrientes.kcal * 1.5).toBeCloseTo(195, 0)
  })

  it('el SQL versionado es el que sale del generador', () => {
    expect(readFileSync(RUTA_MIGRACION, 'utf8').replaceAll('\r\n', '\n')).toBe(generarSql(catalogo))
  })

  it('un nutriente sin dato queda NULL y no 0', () => {
    const item = {
      fdc_id: 1,
      base: 'sr_legacy',
      descripcion_usda: 'X',
      nombre: 'Inventado',
      estado: 'listo',
      sinonimos: [],
      porciones: [{ nombre: 'unidad', gramos: 10, predeterminada: true }],
    }
    const fuente = new Map([
      ['sr_legacy:1', { fdcId: 1, description: 'X', foodNutrients: [] }],
    ])
    const extraidos = extraerValores([item], fuente)
    expect(Object.values(extraidos[0].nutrientes)).toEqual(Array(8).fill(null))
    expect(generarSql(armarCatalogo([item], { alimentos: extraidos }))).toContain(
      `'listo', ${Array(8).fill('NULL').join(', ')}, 'usda_sr'`,
    )
  })

  it('marca la energía que se aparta más de 15 % de Atwater', () => {
    const nutrientes = { kcal: 100, proteinas_g: 10, carbohidratos_g: 0, grasas_g: 0 }
    expect(revisarAtwater([{ nombre: 'Inventado', nutrientes, alcohol_g: 0 }])).toHaveLength(1)
  })
})
