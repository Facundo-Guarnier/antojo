/**
 * Genera `supabase/migrations-draft/catalogo_compras.sql` desde `compras.json`: rubro y cómo se compra cada alimento.
 * Uso: node tools/catalogo/generar-compras.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { armarCatalogo, leerEntradas } from './generar-sql.mjs'
import { exigirCompras } from './reglas.mjs'

export const RUTA_COMPRAS_SQL = path.join(
  import.meta.dirname,
  '../../supabase/migrations-draft/catalogo_compras.sql',
)

export function leerCompras() {
  return JSON.parse(readFileSync(path.join(import.meta.dirname, 'compras.json'), 'utf8'))
}

const texto = (s) => (s === undefined || s === null ? 'NULL' : `'${String(s).replaceAll("'", "''")}'`)

export function generarSqlDeCompras(catalogo, entradas) {
  const ids = new Map(catalogo.map((a) => [a.nombre, a.id]))
  const compras = new Map(entradas.map((e) => [e.nombre, e]))
  const filas = catalogo.map((a) => {
    const { rubro, compra } = compras.get(a.nombre)
    const valores = [
      texto(a.id),
      texto(rubro),
      texto(compra?.de && ids.get(compra.de)),
      texto(compra?.nombre),
      compra?.factor ?? 'NULL',
    ]
    return `  (${valores.join(', ')})`
  })
  const columnas = ['rubro', 'compra_id', 'compra_nombre', 'compra_factor']
  const nuevas = ['v.rubro', 'v.compra_id::uuid', 'v.compra_nombre', 'v.compra_factor::numeric']

  return `-- Cómo se compra cada uno de los ${catalogo.length} alimentos del catálogo de Antojo: rubro, crudo equivalente y factor.
-- Generado por tools/catalogo/generar-compras.mjs: no editar a mano. Las fuentes están en tools/catalogo/compras.json.
-- Requiere antojo_cocina y el catálogo. Solo toca el catálogo común y se puede correr más de una vez.

update antojo.alimentos as a set
${columnas.map((c, i) => `  ${c} = ${nuevas[i]}`).join(',\n')}
from (values
${filas.join(',\n')}
) as v(id, ${columnas.join(', ')})
where a.id = v.id::uuid
  and a.dueno is null
  and (${columnas.map((c) => `a.${c}`).join(', ')})
    is distinct from (${nuevas.join(', ')});
`
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { seleccion, valores } = leerEntradas()
  const catalogo = armarCatalogo(seleccion, valores)
  const { alimentos } = leerCompras()
  exigirCompras(catalogo, alimentos)
  writeFileSync(RUTA_COMPRAS_SQL, generarSqlDeCompras(catalogo, alimentos))
  const con = alimentos.filter((e) => e.compra)
  const cocidos = catalogo.filter((a) => a.estado === 'cocido')
  const sinFactor = cocidos.filter((a) => !alimentos.find((e) => e.nombre === a.nombre).compra)
  console.log(`${catalogo.length} alimentos: ${con.filter((e) => e.compra.de).length} con crudo del catálogo, ${con.filter((e) => e.compra.nombre).length} con nombre de compra`)
  console.log(`Cocidos: ${cocidos.length}, sin equivalencia ${sinFactor.length}: ${sinFactor.map((a) => a.nombre).join('; ')}`)
  console.log(`Con duda: ${con.filter((e) => e.compra.duda).length}`)
}
