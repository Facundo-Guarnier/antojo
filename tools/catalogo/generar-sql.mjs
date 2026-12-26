/**
 * Genera `supabase/migrations-draft/catalogo_piloto.sql` desde `alimentos.json` y `valores.json`.
 * Uso: node tools/catalogo/generar-sql.mjs
 */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { NUTRIENTES } from './traer-valores.mjs'

const ESPACIO_UUID = 'antojo:catalogo'
const ORIGENES = { sr_legacy: 'usda_sr', fndds: 'usda_fndds' }
const COLUMNAS_N = Object.keys(NUTRIENTES)
export const DESVIO_ATWATER_MAXIMO = 0.15

export function calcularId(...partes) {
  const bytes = createHash('sha1')
    .update([ESPACIO_UUID, ...partes].join('|'))
    .digest()
    .subarray(0, 16)
  bytes[6] = (bytes[6] & 0x0f) | 0x50
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const h = bytes.toString('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export function armarCatalogo(seleccion, valores) {
  const porClave = new Map(valores.alimentos.map((v) => [`${v.base}:${v.fdc_id}`, v]))
  return seleccion.map((item) => {
    const valor = porClave.get(`${item.base}:${item.fdc_id}`)
    if (!valor) throw new Error(`${item.fdc_id}: sin valores; correr traer-valores.mjs`)
    const origen = ORIGENES[item.base]
    const codigo = String(item.fdc_id)
    const porciones = item.porciones.map((p, orden) => {
      const gramos = p.usda ? valor.porciones_usda[p.nombre] : p.gramos
      if (!(gramos > 0)) throw new Error(`${item.nombre}: la porción "${p.nombre}" no tiene gramos`)
      return {
        id: calcularId(origen, codigo, item.nombre, p.nombre),
        nombre: p.nombre,
        gramos,
        orden,
        predeterminada: p.predeterminada === true,
        deUsda: Boolean(p.usda),
      }
    })
    if (porciones.filter((p) => p.predeterminada).length !== 1) {
      throw new Error(`${item.nombre}: tiene que haber una sola porción predeterminada`)
    }
    return {
      id: calcularId(origen, codigo, item.nombre),
      nombre: item.nombre,
      sinonimos: item.sinonimos,
      estado: item.estado,
      nutrientes: valor.nutrientes,
      alcohol_g: valor.alcohol_g,
      origen,
      origen_codigo: codigo,
      porciones,
    }
  })
}

/** Alimentos cuya energía declarada se aparta de 4/4/9 (y 7 del alcohol). */
export function revisarAtwater(catalogo) {
  return catalogo.flatMap(({ nombre, nutrientes: n, alcohol_g }) => {
    if ([n.kcal, n.proteinas_g, n.carbohidratos_g, n.grasas_g].includes(null)) return []
    const calculadas =
      4 * n.proteinas_g + 4 * n.carbohidratos_g + 9 * n.grasas_g + 7 * (alcohol_g ?? 0)
    if (n.kcal === 0 && calculadas === 0) return []
    const desvio = Math.abs(calculadas - n.kcal) / (n.kcal || calculadas)
    return desvio > DESVIO_ATWATER_MAXIMO
      ? [{ nombre, kcal: n.kcal, calculadas: Number(calculadas.toFixed(2)), desvio }]
      : []
  })
}

const texto = (s) => `'${String(s).replaceAll("'", "''")}'`
const numero = (n) => (n === null || n === undefined ? 'NULL' : String(n))
const lista = (xs) =>
  xs.length ? `array[${xs.map(texto).join(', ')}]::text[]` : `'{}'::text[]`

export function generarSql(catalogo) {
  const columnas = [
    'id',
    'dueno',
    'nombre',
    'sinonimos',
    'estado',
    ...COLUMNAS_N,
    'origen',
    'origen_codigo',
    'revision',
  ]
  const filasAlimentos = catalogo.map(
    (a) =>
      `  (${[
        texto(a.id),
        'NULL',
        texto(a.nombre),
        lista(a.sinonimos),
        texto(a.estado),
        ...COLUMNAS_N.map((c) => numero(a.nutrientes[c])),
        texto(a.origen),
        texto(a.origen_codigo),
        texto('sin_revisar'),
      ].join(', ')})`,
  )
  const porciones = catalogo.flatMap((a) => a.porciones.map((p) => ({ ...p, alimento: a })))
  const filasPorciones = porciones.map(
    (p) =>
      `  (${[
        texto(p.id),
        texto(p.alimento.id),
        texto(p.nombre),
        numero(p.gramos),
        numero(p.orden),
        String(p.predeterminada),
      ].join(', ')})`,
  )
  const actualizables = ['sinonimos', 'estado', ...COLUMNAS_N]
  const tupla = (prefijo, cols) => `(${cols.map((c) => `${prefijo}.${c}`).join(', ')})`

  return `-- Catálogo piloto de Antojo. Generado por tools/catalogo/generar-sql.mjs: no editar a mano.
-- Valores por 100 g de USDA FoodData Central (CC0). Ver docs/catalogo.md.
-- Requiere el esquema antojo. Se puede correr más de una vez.

insert into antojo.alimentos as a
  (${columnas.join(', ')})
values
${filasAlimentos.join(',\n')}
on conflict (origen, origen_codigo, nombre) where dueno is null
do update set
${actualizables.map((c) => `  ${c} = excluded.${c},`).join('\n')}
  revision = case
    when ${tupla('a', COLUMNAS_N)}
      is distinct from ${tupla('excluded', COLUMNAS_N)}
    then 'sin_revisar'
    else a.revision
  end
where ${tupla('a', actualizables)}
  is distinct from ${tupla('excluded', actualizables)};

update antojo.porciones
set predeterminada = false
where predeterminada
  and id in (
${porciones
  .filter((p) => !p.predeterminada)
  .map((p) => `    ${texto(p.id)}`)
  .join(',\n')}
  );

insert into antojo.porciones as p
  (id, alimento_id, nombre, gramos, orden, predeterminada)
values
${filasPorciones.join(',\n')}
on conflict (id) do update set
  gramos = excluded.gramos,
  orden = excluded.orden,
  predeterminada = excluded.predeterminada
where (p.gramos, p.orden, p.predeterminada)
  is distinct from (excluded.gramos, excluded.orden, excluded.predeterminada);
`
}

export const RUTA_SQL = path.join(
  import.meta.dirname,
  '../../supabase/migrations-draft/catalogo_piloto.sql',
)

export function leerEntradas() {
  const leer = (nombre) =>
    JSON.parse(readFileSync(path.join(import.meta.dirname, nombre), 'utf8'))
  return { seleccion: leer('alimentos.json'), valores: leer('valores.json') }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { seleccion, valores } = leerEntradas()
  const catalogo = armarCatalogo(seleccion, valores)
  writeFileSync(RUTA_SQL, generarSql(catalogo))
  const porciones = catalogo.flatMap((a) => a.porciones)
  console.log(
    `${catalogo.length} alimentos, ${porciones.length} porciones (${porciones.filter((p) => p.deUsda).length} de USDA)`,
  )
  const nulos = catalogo.flatMap((a) =>
    COLUMNAS_N.filter((c) => a.nutrientes[c] === null).map((c) => `${a.nombre}: ${c}`),
  )
  console.log(`Nutrientes sin dato (NULL): ${nulos.length}`, nulos)
  console.log('Fuera de Atwater:', revisarAtwater(catalogo))
  const arroz = catalogo.find((a) => a.nombre === 'Arroz blanco, cocido')
  console.log(`Arroz cocido, 150 g: ${arroz.nutrientes.kcal * 1.5} kcal`)
}
