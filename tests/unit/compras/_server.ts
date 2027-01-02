import { vi } from 'vitest'
import { ErrorDeDatos } from '@/datos/cliente'
import type { Pedido } from '@/datos/lista/base'
import { aplicar, type Cambio, type ItemDeLista, type Lista } from '@/datos/lista/modelo'

export const crearItem = (id: string, cambios: Partial<ItemDeLista> = {}): ItemDeLista => ({
  id,
  origen: 'plan',
  nombre: id,
  rubro: 'almacen',
  gramos: 300,
  unidades: null,
  unidad: null,
  cocido: false,
  cantidad: null,
  tachado_en: null,
  tachado_gramos: null,
  quitado: false,
  created_at: '2026-03-09T12:00:00Z',
  ...cambios,
})

export const LISTA: Lista = {
  desde: '2026-03-09',
  hasta: '2026-03-15',
  armada_en: '2026-03-09T12:00:00Z',
}

export const sinRed = () => new ErrorDeDatos('Failed to fetch', { motivo: null })
export const rechazo = () =>
  new ErrorDeDatos('x', { motivo: 'dato_invalido', status: 400, code: '23514' })

/** La base, de mentira. `red` en `false` hace fallar todo como si no hubiera señal. */
export function crearServer() {
  const server = {
    red: true,
    sesion: 'ana',
    lista: LISTA as Lista | null,
    items: [] as ItemDeLista[],
    recibidos: [] as Cambio[],
    pedidos: [] as Pedido[],
    /** Para cortar o demorar en un punto exacto. Con `despues`, la base ya lo guardó. */
    alSubir: null as ((cambio: Cambio, despues: boolean) => void | Promise<void>) | null,
    alTraer: null as (() => void | Promise<void>) | null,
  }
  const conRed = () => {
    if (!server.red) throw sinRed()
  }
  const base = {
    exigirLaCuenta: vi.fn(async (cuenta: string) => {
      conRed()
      if (server.sesion !== cuenta) throw new ErrorDeDatos('x', { motivo: 'sin_acceso' })
    }),
    traerLista: vi.fn(async () => {
      conRed()
      const foto = { lista: server.lista, items: [...server.items] }
      await server.alTraer?.()
      return foto
    }),
    subirCambio: vi.fn(async (_cuenta: string, cambio: Cambio) => {
      conRed()
      await server.alSubir?.(cambio, false)
      server.items = aplicar(server.items, cambio)
      server.recibidos.push(cambio)
      await server.alSubir?.(cambio, true)
    }),
    armar: vi.fn(async (pedido: Pedido) => {
      conRed()
      server.pedidos.push(pedido)
      server.lista = { ...LISTA, armada_en: '2026-03-10T12:00:00Z' }
      server.items = [...server.items, crearItem('nuevo')]
      return 2
    }),
  }
  return { server, base }
}
