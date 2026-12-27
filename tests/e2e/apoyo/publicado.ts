import { readFileSync } from 'node:fs'
import path from 'node:path'

export const PUERTO_DEL_BUILD = 5284
export const SALIDA_DEL_BUILD = 'node_modules/.e2e/dist'

const cabeceras = readFileSync(
  path.resolve(import.meta.dirname, '../../../public/_headers'),
  'utf8'
)
const url = /connect-src[^;]*?(https:\/\/[a-z0-9]+\.supabase\.co)/.exec(cabeceras)?.[1]
if (!url) throw new Error('El connect-src de public/_headers no nombra el proyecto de Supabase')

/**
 * La base que nombra la CSP. El build se hace con esta URL para probar la política tal cual se publica; ningún pedido
 * sale a internet: `publicado.spec.ts` los contesta con la base local.
 */
export const URL_PUBLICADA = url
