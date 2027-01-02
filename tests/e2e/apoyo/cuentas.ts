import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { leerEntorno } from './entorno'

const { URL_LOCAL, SERVICE, CONTENEDOR_DB, USUARIOS_DEMO, comandoDocker } = await leerEntorno()

export { USUARIOS_DEMO }

export interface Cuenta {
  id: string
  email: string
  clave: string
}

/** SQL en la base local. Devuelve las filas, con las columnas separadas por `|`. */
export function sql(texto: string): string[] {
  const psql = 'psql -X -q -U postgres -d postgres -tA -v ON_ERROR_STOP=1 -f -'.split(' ')
  const [comando, args] = comandoDocker(['exec', '-i', CONTENEDOR_DB, ...psql])
  const r = spawnSync(comando, args, { input: texto, encoding: 'utf8' })
  if (r.status !== 0) throw new Error(r.stderr.trim() || 'psql falló')
  return r.stdout.trim().split(/\r?\n/).filter(Boolean)
}

async function admin(ruta: string, metodo: string, cuerpo?: object) {
  const r = await fetch(`${URL_LOCAL}/auth/v1/admin${ruta}`, {
    method: metodo,
    headers: {
      apikey: SERVICE,
      Authorization: `Bearer ${SERVICE}`,
      'Content-Type': 'application/json',
    },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  })
  if (!r.ok) throw new Error(`auth/admin ${metodo} respondió ${r.status}: ${await r.text()}`)
  return (await r.json()) as { id?: string }
}

/** Una cuenta nueva, solo con acceso a Antojo y sin ningún dato. Se borra con `borrarCuenta`. */
export async function crearCuenta(): Promise<Cuenta> {
  const marca = randomUUID()
  const datos = { email: `e2e-antojo-${marca}@guarnold.test`, clave: `clave-${marca}` }
  const { id } = await admin('/users', 'POST', {
    email: datos.email,
    password: datos.clave,
    email_confirm: true,
  })
  if (!id) throw new Error('GoTrue no devolvió el id de la cuenta')
  const cuenta = { ...datos, id }
  try {
    sql(`INSERT INTO plataforma.app_access (user_id, app, nota) VALUES ('${id}', 'antojo', 'E2E');`)
  } catch (error) {
    await borrarCuenta(cuenta)
    throw error
  }
  return cuenta
}

/** Borra esa cuenta y, por cascada, todo lo suyo. Una que no creó la suite no se toca. */
export async function borrarCuenta({ id, email }: Cuenta): Promise<void> {
  if (!email.startsWith('e2e-antojo-')) throw new Error('Solo se borran las cuentas de los E2E')
  await admin(`/users/${id}`, 'DELETE')
}

const TABLAS = [
  'alimentos',
  'porciones',
  'comidas',
  'ingredientes',
  'registros',
  'registro_items',
  'dias',
  'sensaciones',
  'objetivos',
  'eventos',
  'plan',
  'tandas',
  'tanda_items',
  'listas',
  'lista_items',
  'claves_ia',
  'modelos_ia',
  'preferencias',
] as const

/** `porciones` no tiene dueño propio: es el de su alimento. */
const suyas = (tabla: string, id: string) =>
  tabla === 'porciones'
    ? `antojo.porciones p JOIN antojo.alimentos a ON a.id = p.alimento_id WHERE a.dueno = '${id}'`
    : `antojo.${tabla} WHERE dueno = '${id}'`

/** Cuántas filas tiene la cuenta en cada tabla, contadas sin pasar por los permisos. */
export function filasDe({ id }: Cuenta): Record<(typeof TABLAS)[number], number> {
  const filas = sql(
    TABLAS.map((t) => `SELECT '${t}', count(*) FROM ${suyas(t, id)};`).join('\n')
  ).map((fila) => fila.split('|'))
  return Object.fromEntries(filas.map(([tabla, n]) => [tabla, Number(n)])) as ReturnType<
    typeof filasDe
  >
}
