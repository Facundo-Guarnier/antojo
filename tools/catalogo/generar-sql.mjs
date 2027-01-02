/**
 * Genera `supabase/migrations-draft/catalogo_corregido.sql` desde `alimentos.json` y `valores.json`.
 * Uso: node tools/catalogo/generar-sql.mjs
 */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { avisosDeValores, exigirEtiqueta, exigirReglas, revisarAtwater } from './reglas.mjs'
import { NUTRIENTES } from './traer-valores.mjs'

// Los IDs son UUID v5, que por norma usa SHA-1: solo arma un identificador estable, no protege nada.
const ESPACIO_CATALOGO = 'antojo:catalogo'
const ORIGENES = { sr_legacy: 'usda_sr', fndds: 'usda_fndds', etiqueta: 'etiqueta' }
const COLUMNAS_N = Object.keys(NUTRIENTES)

export function calcularId(...partes) {
  const bytes = createHash('sha1')
    .update([ESPACIO_CATALOGO, ...partes].join('|'))
    .digest()
    .subarray(0, 16)
  bytes[6] = (bytes[6] & 0x0f) | 0x50
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const h = bytes.toString('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/**
 * Lleva lo declarado a 100 g, con un decimal. En las bebidas, 1 ml cuenta como 1 g.
 * `null` es que la etiqueta no lo dice; lo que declara como «no aporta cantidades significativas» es 0.
 */
export function calcularPor100({ valores, valores_por, sin_cantidad_significativa = [] }) {
  return Object.fromEntries(
    COLUMNAS_N.map((columna) => {
      const declarado = sin_cantidad_significativa.includes(columna) ? 0 : valores[columna]
      // El redondeo previo saca el ruido binario: 11,25 no puede quedar en 11,2499999.
      const decimos = Number(((declarado * 1000) / valores_por.cantidad).toFixed(6))
      return [columna, declarado === null ? null : Math.round(decimos) / 10]
    })
  )
}

function leerValor(item, porClave) {
  if (item.base === 'etiqueta') {
    exigirEtiqueta(item)
    return {
      codigo: item.codigo,
      nutrientes: calcularPor100(item.etiqueta),
      alcohol_g: null,
      porciones_usda: {},
    }
  }
  const valor = porClave.get(`${item.base}:${item.fdc_id}`)
  if (!valor) throw new Error(`${item.fdc_id}: sin valores; correr traer-valores.mjs`)
  return { ...valor, codigo: String(item.fdc_id) }
}

export function armarCatalogo(seleccion, valores) {
  const porClave = new Map(valores.alimentos.map((v) => [`${v.base}:${v.fdc_id}`, v]))
  return seleccion.map((item) => {
    const valor = leerValor(item, porClave)
    const origen = ORIGENES[item.base]
    const { codigo } = valor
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
    return {
      id: calcularId(origen, codigo, item.nombre),
      nombre: item.nombre,
      sinonimos: item.sinonimos,
      estado: item.estado,
      nutrientes: valor.nutrientes,
      alcohol_g: valor.alcohol_g,
      origen,
      origen_codigo: codigo,
      revision: item.revision,
      duda: item.duda,
      excepcion_atwater: item.excepcion_atwater,
      porciones,
    }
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
        texto(a.revision),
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

  const sinRevisar = catalogo.filter((a) => a.revision === 'sin_revisar').length
  const deEtiqueta = catalogo.filter((a) => a.origen === 'etiqueta').length

  return `-- Catálogo de Antojo: ${catalogo.length} alimentos (${sinRevisar} sin revisar) y ${porciones.length} porciones. Reemplaza al piloto y al ampliado.
-- Generado por tools/catalogo/generar-sql.mjs: no editar a mano.
-- Valores por 100 g: ${catalogo.length - deEtiqueta} de USDA FoodData Central (CC0) y ${deEtiqueta} de etiquetas publicadas por la marca. NULL es sin dato.
-- Las fuentes están en tools/catalogo/alimentos.json. Ver docs/catalogo.md.
-- Requiere el esquema antojo. Se puede correr más de una vez.
-- La revisión del catálogo se aplica si cambian los nutrientes o si la fila estaba sin revisar.
-- Lo que ya no está en la lista se archiva, no se borra: puede estar en una comida o en un registro.

insert into antojo.alimentos as a
  (${columnas.join(', ')})
values
${filasAlimentos.join(',\n')}
on conflict (origen, origen_codigo, nombre) where dueno is null
do update set
  archivado_en = null,
${actualizables.map((c) => `  ${c} = excluded.${c},`).join('\n')}
  revision = case
    when a.revision = 'sin_revisar'
      or ${tupla('a', COLUMNAS_N)}
        is distinct from ${tupla('excluded', COLUMNAS_N)}
    then excluded.revision
    else a.revision
  end
where ${tupla('a', actualizables)}
  is distinct from ${tupla('excluded', actualizables)}
  or (a.revision = 'sin_revisar' and excluded.revision = 'revisado')
  or a.archivado_en is not null;

update antojo.alimentos
set archivado_en = now()
where dueno is null
  and archivado_en is null
  and id not in (
${catalogo.map((a) => `    ${texto(a.id)}`).join(',\n')}
  );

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
  '../../supabase/migrations-draft/catalogo_corregido.sql',
)

export function leerEntradas() {
  const leer = (nombre) =>
    JSON.parse(readFileSync(path.join(import.meta.dirname, nombre), 'utf8'))
  return { seleccion: leer('alimentos.json'), valores: leer('valores.json') }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { seleccion, valores } = leerEntradas()
  const catalogo = armarCatalogo(seleccion, valores)
  exigirReglas(catalogo)
  writeFileSync(RUTA_SQL, generarSql(catalogo))
  const porciones = catalogo.flatMap((a) => a.porciones)
  console.log(
    `${catalogo.length} alimentos, ${porciones.length} porciones (${porciones.filter((p) => p.deUsda).length} de USDA)`,
  )
  console.log(`De etiqueta: ${catalogo.filter((a) => a.origen === 'etiqueta').length}`)
  const sinRevisar = catalogo.filter((a) => a.revision === 'sin_revisar')
  console.log(`Revisados: ${catalogo.length - sinRevisar.length}. Sin revisar: ${sinRevisar.length}`)
  const nulos = catalogo.flatMap((a) =>
    COLUMNAS_N.filter((c) => a.nutrientes[c] === null).map((c) => `${a.nombre}: ${c}`),
  )
  console.log(`Nutrientes sin dato (NULL): ${nulos.length}`, nulos)
  console.log(
    `Fuera de Atwater: ${revisarAtwater(catalogo).length} (${catalogo.filter((a) => a.excepcion_atwater).length} con excepción)`,
  )
  console.log('Reglas que no pasan los sin revisar:', avisosDeValores(catalogo))
  const arroz = catalogo.find((a) => a.nombre === 'Arroz blanco, cocido')
  console.log(`Arroz cocido, 150 g: ${arroz.nutrientes.kcal * 1.5} kcal`)
}
