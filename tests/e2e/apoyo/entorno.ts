import { existsSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

interface Credenciales {
  email: string
  clave: string
}

/** Lo que se usa de `guarnold-id/tools/local/entorno.mjs`: la base local compartida y sus claves de demo. */
interface Entorno {
  URL_LOCAL: string
  ANON: string
  SERVICE: string
  CONTENEDOR_DB: string
  USUARIOS_DEMO: Record<'dev' | 'superadmin' | 'sinAcceso', Credenciales>
  anfitrionDocker: () => string | null
  comandoDocker: (args: string[]) => [comando: string, args: string[]]
}

const ARCHIVO = path.resolve(import.meta.dirname, '../../../../guarnold-id/tools/local/entorno.mjs')

/** Las claves se importan: no van en un `.env`, ni se escriben en este repo. */
export async function leerEntorno(): Promise<Entorno> {
  if (!existsSync(ARCHIVO)) throw new Error('Los E2E necesitan el repo guarnold-id al lado de este')
  const entorno = (await import(pathToFileURL(ARCHIVO).href)) as Entorno
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(entorno.URL_LOCAL)) {
    throw new Error('Los E2E crean y borran cuentas: solo corren contra 127.0.0.1')
  }
  return entorno
}
