import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  armarCatalogo,
  calcularPor100,
  generarSql,
  leerEntradas,
  RUTA_SQL,
} from './generar-sql.mjs'
import {
  avisosDeValores,
  erroresDeForma,
  exigirEtiqueta,
  exigirReglas,
  normalizar,
  revisarAtwater,
} from './reglas.mjs'
import { extraerValores } from './traer-valores.mjs'

const { seleccion, valores } = leerEntradas()
const catalogo = armarCatalogo(seleccion, valores)

const MIGRACIONES = path.join(import.meta.dirname, '../../supabase/migrations')
const leerSql = (ruta) => readFileSync(ruta, 'utf8').replaceAll('\r\n', '\n')

/** El borrador; una vez promovido, la migración. */
function rutaDelSql() {
  if (existsSync(RUTA_SQL)) return RUTA_SQL
  const promovida = readdirSync(MIGRACIONES).find((f) => f.endsWith('_catalogo_corregido.sql'))
  return path.join(MIGRACIONES, promovida)
}

const alimento = (cambios = {}) => ({
  nombre: 'Inventado',
  sinonimos: [],
  estado: 'listo',
  nutrientes: {
    kcal: 80,
    proteinas_g: 10,
    carbohidratos_g: 10,
    grasas_g: 0,
    fibra_g: null,
    sodio_mg: null,
    calcio_mg: null,
    hierro_mg: null,
  },
  alcohol_g: 0,
  origen: 'usda_sr',
  origen_codigo: '1',
  revision: 'revisado',
  porciones: [{ nombre: 'unidad', gramos: 10, predeterminada: true }],
  ...cambios,
})
const conNutrientes = (cambios, resto = {}) => {
  const base = alimento(resto)
  return { ...base, nutrientes: { ...base.nutrientes, ...cambios } }
}

describe('catálogo', () => {
  it('tiene identificadores únicos', () => {
    expect(new Set(catalogo.map((a) => a.id)).size).toBe(catalogo.length)
    const porciones = catalogo.flatMap((a) => a.porciones)
    expect(new Set(porciones.map((p) => p.id)).size).toBe(porciones.length)
  })

  it('cumple las reglas fijas', () => {
    expect(() => exigirReglas(catalogo)).not.toThrow()
  })

  it.each([
    ['20261226172941_catalogo_piloto.sql', 30, ['Queso cremoso']],
    [
      '20261228162234_catalogo_ampliado.sql',
      319,
      [
        'Agua saborizada',
        'Arvejas en lata, escurridas',
        'Asado de tira, cocido',
        'Asado de tira, crudo',
        'Bola de fraile',
        'Café con leche',
        'Galletitas tipo María',
        'Gaseosa lima limón',
        'Jugo en polvo, preparado',
        'Masa de hojaldre, cruda',
        'Mayonesa light',
        'Ñoquis de papa',
        'Paleta vacuna (roast beef), a la cacerola',
        'Paleta vacuna (roast beef), cruda',
        'Palitos salados',
        'Queso cremoso',
        'Sándwich de lomito',
        'Sushi surtido',
        'Tarta de espinaca',
        'Tarta de jamón y queso',
        'Tofu firme, crudo',
        'Vacío, a la parrilla',
        'Vacío, crudo',
        'Zapallo, hervido',
      ],
    ],
  ])('de %s solo quedan afuera las bajas conocidas', (archivo, total, bajas) => {
    const filas = [
      ...leerSql(path.join(MIGRACIONES, archivo)).matchAll(
        /^ {2}\('([0-9a-f-]{36})', NULL, '((?:[^']|'')*)'/gm
      ),
    ]
    expect(filas).toHaveLength(total)
    const actuales = new Set(catalogo.map((a) => a.id))
    const afuera = filas.filter(([, id]) => !actuales.has(id)).map(([, , nombre]) => nombre)
    expect(afuera.sort((a, b) => a.localeCompare(b, 'es'))).toEqual(bajas)
  })

  it('archiva lo que no está en la lista, sin borrar, y recupera lo que vuelve', () => {
    const sql = generarSql([{ ...alimento(), id: 'a' }])
    expect(sql).toMatch(/set archivado_en = now\(\)\nwhere dueno is null[\s\S]*id not in \(\n {4}'a'\n/)
    expect(sql).toContain('  archivado_en = null,')
    expect(sql).toContain('or a.archivado_en is not null;')
    expect(sql).not.toMatch(/\bdelete\b/i)
  })

  it('150 g de arroz cocido son 195 kcal', () => {
    const arroz = catalogo.find((a) => a.nombre === 'Arroz blanco, cocido')
    expect(arroz.nutrientes.kcal * 1.5).toBeCloseTo(195, 0)
  })

  it('el SQL guardado es el que sale del generador', () => {
    expect(leerSql(rutaDelSql())).toBe(generarSql(catalogo))
  })

  it('el SQL lleva la revisión que declara cada alimento', () => {
    const sql = generarSql([
      { ...alimento({ nombre: 'Uno' }), id: 'a' },
      { ...alimento({ nombre: 'Dos', revision: 'sin_revisar' }), id: 'b' },
    ])
    expect(sql).toMatch(/'Uno'.*'revisado'\),/)
    expect(sql).toMatch(/'Dos'.*'sin_revisar'\)/)
    expect(sql).toContain('then excluded.revision')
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
      revision: 'sin_revisar',
    }
    const fuente = new Map([['sr_legacy:1', { fdcId: 1, description: 'X', foodNutrients: [] }]])
    const extraidos = extraerValores([item], fuente)
    expect(Object.values(extraidos[0].nutrientes)).toEqual(Array(8).fill(null))
    expect(generarSql(armarCatalogo([item], { alimentos: extraidos }))).toContain(
      `'listo', ${Array(8).fill('NULL').join(', ')}, 'usda_sr'`
    )
  })
})

describe('etiquetas', () => {
  const VACIOS = Object.fromEntries(Object.keys(alimento().nutrientes).map((c) => [c, null]))
  const etiqueta = (cambios = {}) => ({
    url: 'https://ejemplo.com.ar/producto',
    leida: '2026-12-28',
    porcion: { cantidad: 28, unidad: 'g' },
    valores_por: { cantidad: 28, unidad: 'g' },
    valores: { ...VACIOS, kcal: 76, proteinas_g: 1.6, carbohidratos_g: 12, grasas_g: 2.4 },
    ...cambios,
  })
  const item = (cambios) => ({ nombre: 'X', codigo: 'x-1', etiqueta: etiqueta(cambios) })

  it('lleva la porción a 100 g con un decimal', () => {
    expect(calcularPor100(etiqueta())).toEqual({
      ...VACIOS,
      kcal: 271.4,
      proteinas_g: 5.7,
      carbohidratos_g: 42.9,
      grasas_g: 8.6,
    })
    const mitad = { valores_por: { cantidad: 40, unidad: 'g' }, valores: { ...VACIOS, grasas_g: 4.5 } }
    expect(calcularPor100(etiqueta(mitad)).grasas_g).toBe(11.3)
  })

  it('lo no declarado queda en null; «sin cantidad significativa» es 0', () => {
    const por100 = calcularPor100(etiqueta({ sin_cantidad_significativa: ['fibra_g'] }))
    expect(por100.fibra_g).toBe(0)
    expect(por100.sodio_mg).toBeNull()
  })

  it('usa el código propio y el origen «etiqueta»', () => {
    const completo = {
      ...alimento({ nombre: 'X', revision: 'sin_revisar' }),
      ...item(),
      base: 'etiqueta',
    }
    const [armado] = armarCatalogo([completo], { alimentos: [] })
    expect(armado).toMatchObject({ origen: 'etiqueta', origen_codigo: 'x-1' })
    expect(generarSql([armado])).toContain("NULL, NULL, NULL, NULL, 'etiqueta', 'x-1'")
  })

  it('acepta una etiqueta completa', () => {
    expect(() => exigirEtiqueta(item())).not.toThrow()
  })

  it.each([
    ['sin dirección', { url: undefined }],
    ['con una dirección que no es web', { url: 'file:///x' }],
    ['sin fecha', { leida: undefined }],
    ['sin porción', { porcion: undefined }],
    ['con porción en cero', { valores_por: { cantidad: 0, unidad: 'g' } }],
    ['con un nutriente sin escribir', { valores: { kcal: 1 } }],
    ['con un nutriente que no existe', { valores: { ...VACIOS, azucares_g: 1 } }],
    ['con 0 y valor a la vez', { sin_cantidad_significativa: ['kcal'] }],
  ])('rechaza una etiqueta %s', (_, cambios) => {
    expect(() => exigirEtiqueta(item(cambios))).toThrow('etiqueta incompleta')
  })

  it('rechaza un código que no es estable', () => {
    expect(() => exigirEtiqueta({ ...item(), codigo: 'Con Espacios' })).toThrow('código')
  })
})

describe('reglas fijas', () => {
  it('un alimento correcto pasa', () => {
    expect(() => exigirReglas([alimento()])).not.toThrow()
  })

  it('compara nombres sin mayúsculas ni tildes', () => {
    expect(normalizar(' Ñandú ÁCIDO ')).toBe('nandu acido')
    const errores = erroresDeForma([
      alimento({ nombre: 'Maní' }),
      alimento({ nombre: 'mani', origen_codigo: '2' }),
    ])
    expect(errores).toEqual(['mani: nombre repetido'])
  })

  it('rechaza un sinónimo que es el nombre de otro alimento, no el propio', () => {
    const otro = alimento({ nombre: 'Sandía', sinonimos: ['sandia'], origen_codigo: '2' })
    expect(erroresDeForma([alimento(), otro])).toEqual([])
    expect(erroresDeForma([alimento({ sinonimos: ['sandia'] }), otro])).toHaveLength(1)
  })

  it.each([
    ['dos predeterminadas', [10, 20].map((g) => ({ nombre: `p${g}`, gramos: g, predeterminada: true }))],
    ['ninguna predeterminada', [{ nombre: 'unidad', gramos: 10, predeterminada: false }]],
    ['menos de 1 g', [{ nombre: 'unidad', gramos: 0.9, predeterminada: true }]],
    ['más de 1000 g', [{ nombre: 'unidad', gramos: 1001, predeterminada: true }]],
    ['nombre de más de 60 letras', [{ nombre: 'x'.repeat(61), gramos: 10, predeterminada: true }]],
  ])('rechaza porciones con %s', (_, porciones) => {
    expect(erroresDeForma([alimento({ porciones })])).toHaveLength(1)
  })

  it.each([
    ['nombre largo', { nombre: 'x'.repeat(121) }],
    ['estado desconocido', { estado: 'frito' }],
    ['más de 30 sinónimos', { sinonimos: Array.from({ length: 31 }, (_, i) => `s${i}`) }],
    ['más de 2000 letras de sinónimos', { sinonimos: ['x'.repeat(2001)] }],
    ['código largo', { origen_codigo: '1'.repeat(61) }],
    ['revisión desconocida', { revision: 'quizás' }],
    ['sin revisar y sin duda', { revision: 'sin_revisar' }],
    ['revisado y con duda', { duda: '¿?' }],
  ])('rechaza un alimento con %s', (_, cambios) => {
    expect(erroresDeForma([alimento(cambios)])).toHaveLength(1)
  })

  it.each([
    ['kcal', 1001],
    ['grasas_g', 101],
    ['fibra_g', -1],
    ['sodio_mg', 100001],
  ])('rechaza %s = %s', (columna, valor) => {
    expect(erroresDeForma([conNutrientes({ [columna]: valor })])).toHaveLength(1)
  })

  it('más de 101 g de macros solo entra sin revisar', () => {
    const macros = { kcal: 408, proteinas_g: 2, carbohidratos_g: 100, grasas_g: 0 }
    expect(() => exigirReglas([conNutrientes(macros)])).toThrow('los macros pasan de 100 g')
    const dudoso = conNutrientes(macros, { revision: 'sin_revisar', duda: 'Suma de más.' })
    expect(() => exigirReglas([dudoso])).not.toThrow()
  })

  it('sin energía solo entra sin revisar', () => {
    expect(() => exigirReglas([conNutrientes({ kcal: null })])).toThrow('falta la energía')
  })

  it('fuera de Atwater pide un motivo, y el motivo sobra si no hace falta', () => {
    const fuera = conNutrientes({ kcal: 100 })
    expect(revisarAtwater([fuera])).toHaveLength(1)
    expect(avisosDeValores([fuera])).toHaveLength(1)
    expect(() => exigirReglas([fuera])).toThrow('fuera de Atwater')
    expect(() => exigirReglas([{ ...fuera, excepcion_atwater: 'Motivo.' }])).not.toThrow()
    expect(() => exigirReglas([alimento({ excepcion_atwater: 'Motivo.' })])).toThrow('no necesita')
  })

  it('cuenta la energía del alcohol', () => {
    const vino = conNutrientes(
      { kcal: 85, proteinas_g: 0, carbohidratos_g: 3 },
      { alcohol_g: 10.6 }
    )
    expect(revisarAtwater([vino])).toEqual([])
  })
})
