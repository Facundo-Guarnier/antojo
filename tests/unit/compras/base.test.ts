import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ErrorDeDatos } from '@/datos/cliente'
import { causaDelFallo, exigirLaCuenta, subirCambio, traerLista } from '@/datos/lista/base'
import { crearItem, LISTA } from './_server'

const { pedidos, respuestas, usuarioActual } = vi.hoisted(() => ({
  pedidos: [] as { tabla: string; pasos: [string, unknown[]][] }[],
  respuestas: {} as Record<string, unknown>,
  usuarioActual: vi.fn(),
}))
vi.mock('@/lib/auth', () => ({ usuarioActual }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from(tabla: string) {
      const pasos: [string, unknown[]][] = []
      pedidos.push({ tabla, pasos })
      const consulta: object = new Proxy(
        {},
        {
          get: (_, paso: string) =>
            paso === 'then'
              ? (listo: (r: unknown) => void) =>
                  listo({ data: respuestas[tabla] ?? null, error: null, status: 200 })
              : (...con: unknown[]) => {
                  pasos.push([paso, con])
                  return consulta
                },
        }
      )
      return consulta
    },
  },
}))

beforeEach(() => {
  pedidos.length = 0
  respuestas.listas = LISTA
  respuestas.lista_items = []
})

const fallo = (status?: number, code?: string) =>
  new ErrorDeDatos('x', { motivo: null, status, code })

describe('causaDelFallo', () => {
  it.each([
    ['sin respuesta', fallo(), 'red'],
    ['no se pudo preguntar la sesión', new TypeError('Failed to fetch'), 'red'],
    ['pase vencido', fallo(401, 'PGRST303'), 'sesion'],
    ['sin permiso', fallo(403, '42501'), 'sesion'],
    ['la base caída', fallo(503), 'servidor'],
    ['la base sin actualizar', fallo(404, 'PGRST205'), 'servidor'],
    ['demasiados pedidos', fallo(429), 'servidor'],
    ['un valor que no acepta', fallo(400, '23514'), 'rechazo'],
  ])('%s', (_, error, causa) => expect(causaDelFallo(error)).toBe(causa))
})

it('con otra cuenta, o sin sesión, no deja seguir', async () => {
  usuarioActual.mockResolvedValue({ id: 'beto', email: null })
  const error = await exigirLaCuenta('ana').catch((e: unknown) => e)
  expect(causaDelFallo(error)).toBe('sesion')
  usuarioActual.mockResolvedValue({ id: 'ana', email: null })
  await expect(exigirLaCuenta('ana')).resolves.toBeUndefined()
})

it('lo agregado va con el dueño y sin pisar lo que ya esté', async () => {
  await subirCambio('ana', {
    tipo: 'agregar',
    item: 'pan',
    fila: crearItem('pan', { origen: 'mano', cantidad: '2' }),
  })
  const [nombre, [fila, opciones]] = pedidos[0].pasos[0]
  expect(nombre).toBe('upsert')
  expect(fila).toMatchObject({ id: 'pan', dueno: 'ana', origen: 'mano', cantidad: '2' })
  expect(opciones).toEqual({ onConflict: 'id', ignoreDuplicates: true })
})

it('un rubro que esta versión no conoce va a «Otros», y una respuesta rota es un error', async () => {
  respuestas.lista_items = [{ ...crearItem('a'), rubro: 'mascotas' }]
  expect((await traerLista()).items[0].rubro).toBe('otros')
  respuestas.lista_items = [{ id: 'a' }]
  await expect(traerLista()).rejects.toThrow('respuesta_invalida')
})
