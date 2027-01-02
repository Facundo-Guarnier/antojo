import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { generarSqlDeCompras, leerCompras, RUTA_COMPRAS_SQL } from './generar-compras.mjs'
import { armarCatalogo, leerEntradas } from './generar-sql.mjs'
import { erroresDeCompras, exigirCompras, RUBROS } from './reglas.mjs'

const { seleccion, valores } = leerEntradas()
const catalogo = armarCatalogo(seleccion, valores)
const { fuentes, alimentos } = leerCompras()

const SUPABASE = path.join(import.meta.dirname, '../../supabase')
const leerSql = (ruta) => readFileSync(ruta, 'utf8').replaceAll('\r\n', '\n')
/** El borrador; una vez promovido, la migración. */
function buscarSql(sufijo) {
  const borrador = path.join(SUPABASE, 'migrations-draft', `${sufijo}.sql`)
  if (existsSync(borrador)) return borrador
  const carpeta = path.join(SUPABASE, 'migrations')
  return path.join(carpeta, readdirSync(carpeta).find((f) => f.endsWith(`_${sufijo}.sql`)))
}

const alimento = (nombre, estado, proteinas_g) => ({ nombre, estado, nutrientes: { proteinas_g } })
const CRUDO = alimento('Crudo', 'crudo', 20)
const COCIDO = alimento('Cocido', 'cocido', 28)
const entradaCruda = { nombre: 'Crudo', rubro: 'carniceria' }
const entradaCocida = (compra = {}, rubro = 'carniceria') => ({
  nombre: 'Cocido',
  rubro,
  compra: { de: 'Crudo', factor: 1.4, fuente: 'proteina', detalle: 'inventado', ...compra },
})
const errores = (...entradas) => erroresDeCompras([CRUDO, COCIDO], entradas).join('\n')

describe('reglas de las compras', () => {
  it('acepta un cocido que sale de su crudo', () => {
    expect(errores(entradaCruda, entradaCocida())).toBe('')
  })

  it('exige rubro para todos, y que sea de los que hay', () => {
    expect(errores(entradaCruda)).toMatch('Cocido: sin rubro')
    expect(errores({ nombre: 'Crudo' }, entradaCocida())).toMatch('falta el rubro')
    expect(errores({ ...entradaCruda, rubro: 'kiosco' }, entradaCocida())).toMatch('rubro "kiosco"')
  })

  it('rechaza una cadena y un alimento que sale de sí mismo', () => {
    const otro = { ...entradaCruda, compra: { de: 'Cocido', factor: 1, fuente: 'peso', detalle: 'x' } }
    expect(errores(otro, entradaCocida())).toMatch('cadena')
    expect(errores(entradaCruda, entradaCocida({ de: 'Cocido' }))).toMatch('como sí mismo')
  })

  it('pide motivo si el factor se aparta más de 25 % de la proteína', () => {
    expect(errores(entradaCruda, entradaCocida({ factor: 1.9 }))).toMatch('sin motivo')
    expect(errores(entradaCruda, entradaCocida({ factor: 1.9, motivo: 'se pesó' }))).toBe('')
  })

  it('no deja un factor fuera del rango de su tipo, ni con motivo', () => {
    expect(errores(entradaCruda, entradaCocida({ factor: 0.4, motivo: 'x' }))).toMatch('fuera de 1 a 3.5')
  })

  it('una verdura hervida no gana peso, y el factor sale de lo que rinde', () => {
    const hervida = (compra) =>
      errores({ ...entradaCruda, rubro: 'verduleria' }, entradaCocida({ motivo: 'se pesó', ...compra }, 'verduleria'))
    expect(hervida({ factor: 0.82 })).toMatch('fuera de 0.9 a 3')
    expect(hervida({ factor: 1.06, fuente: 'rendimiento_vegetal', rinde_pct: 94 })).toBe('')
    expect(hervida({ factor: 1.4, fuente: 'rendimiento_vegetal', rinde_pct: 94 })).toMatch('rinde 94 %')
  })

  it('no acepta un cocido con factor sin con qué compararlo', () => {
    const suelto = entradaCocida({ de: undefined, nombre: 'Algo' })
    expect(errores(entradaCruda, suelto)).toMatch('sin el crudo')
  })

  it('el factor de un polvo es el polvo sobre lo preparado', () => {
    const conPolvo = (factor, polvo_g = 4) => ({
      ...entradaCruda,
      compra: { nombre: 'Algo', factor, fuente: 'etiqueta', polvo_g, preparado_g: 200, detalle: 'x' },
    })
    expect(errores(conPolvo(0.02), entradaCocida())).toBe('')
    expect(errores(conPolvo(0.025), entradaCocida())).toMatch('no sale de 4 g de polvo')
    expect(errores(conPolvo(0.005, 1), entradaCocida())).toMatch('fuera de 0.01 a 0.1')
  })

  it('el factor por descarte es comprado sobre comestible', () => {
    const conDescarte = (factor) => ({
      ...entradaCruda,
      compra: { nombre: 'Algo', factor, fuente: 'descarte', descarte_pct: 20, detalle: 'x' },
    })
    expect(errores(conDescarte(1.25), entradaCocida())).toBe('')
    expect(errores(conDescarte(1.2), entradaCocida())).toMatch('no sale del descarte')
  })
})

describe('compras.json', () => {
  it('cubre todo el catálogo y cumple las reglas', () => {
    expect(() => exigirCompras(catalogo, alimentos)).not.toThrow()
  })

  it('cada fuente que usa está citada con su dirección', () => {
    for (const { compra } of alimentos.filter((e) => e.compra && e.compra.fuente !== 'nombre')) {
      expect(fuentes[compra.fuente]?.url).toMatch(/^https:/)
    }
  })

  it('los rubros son los del CHECK de la base', () => {
    const sql = leerSql(buscarSql('antojo_cocina'))
    const check = sql.match(/ADD COLUMN IF NOT EXISTS rubro TEXT CHECK \(rubro IN \(([^)]*)\)/)[1]
    expect([...check.matchAll(/'([a-z_]+)'/g)].map((m) => m[1])).toEqual(RUBROS)
  })

  it('el SQL versionado es el que sale del generador', () => {
    expect(leerSql(buscarSql('catalogo_compras'))).toBe(generarSqlDeCompras(catalogo, alimentos))
    expect(RUTA_COMPRAS_SQL).toMatch('catalogo_compras.sql')
  })
})
