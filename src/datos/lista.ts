import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { nuevoId } from '@/datos/escritura'
import type { ItemDeLista } from '@/datos/lista/modelo'
import { motorDe, type Motor } from '@/datos/lista/motor'

export type { Pedido } from '@/datos/lista/base'
export { RUBROS, type ItemDeLista, type Lista, type Rubro } from '@/datos/lista/modelo'
export type { VistaDeLaLista } from '@/datos/lista/motor'

/** El primer margen es por el redondeo: 5 % más no cambia la compra. */
const MARGEN = 1.05

/** Se compró, y después el plan cambió y hace falta más. */
export const faltaMas = ({ tachado_en, gramos, tachado_gramos }: ItemDeLista) =>
  tachado_en !== null &&
  gramos !== null &&
  tachado_gramos !== null &&
  gramos > tachado_gramos * MARGEN

const accionesDe = (motor: Motor) => ({
  tachar: ({ id, gramos }: ItemDeLista) =>
    motor.anotar({ tipo: 'tachar', item: id, en: new Date().toISOString(), gramos }),
  destachar: ({ id }: ItemDeLista) => motor.anotar({ tipo: 'destachar', item: id }),
  agregar: (nombre: string, cantidad: string | null) => {
    const id = nuevoId()
    const fila: ItemDeLista = {
      id,
      origen: 'mano',
      nombre,
      cantidad,
      rubro: 'otros',
      gramos: null,
      unidades: null,
      unidad: null,
      cocido: false,
      tachado_en: null,
      tachado_gramos: null,
      quitado: false,
      created_at: new Date().toISOString(),
    }
    motor.anotar({ tipo: 'agregar', item: id, fila })
  },
  /** Con `null` vuelve a la calculada. */
  corregir: ({ id }: ItemDeLista, cantidad: string | null) =>
    motor.anotar({ tipo: 'corregir', item: id, cantidad }),
  /** Devuelve cómo deshacerlo. */
  quitar: (item: ItemDeLista): (() => void) => {
    const { id, origen } = item
    if (origen === 'plan') {
      motor.anotar({ tipo: 'quitar', item: id })
      return () => motor.anotar({ tipo: 'traer', item: id })
    }
    motor.anotar({ tipo: 'borrar', item: id })
    return () => motor.anotar({ tipo: 'agregar', item: id, fila: item })
  },
  traer: ({ id }: ItemDeLista) => motor.anotar({ tipo: 'traer', item: id }),
  rearmar: motor.rearmar,
  reintentar: () => void motor.sincronizar({ traer: true }),
})
export type AccionesDeLaLista = ReturnType<typeof accionesDe>

/**
 * La lista de esa cuenta, igual con y sin conexión. La cuenta va aparte porque sin conexión no hay sesión. También la pone al
 * día: `ListaAlDia` se baja aparte y puede no haber llegado.
 */
export function useLista(cuenta: string) {
  const motor = motorDe(cuenta)
  const vista = useSyncExternalStore(motor.suscribir, motor.ver)
  const acciones = useMemo(() => accionesDe(motor), [motor])
  useEffect(() => motor.encender(), [motor])
  return { vista, acciones }
}

/** Mantiene la lista al día mientras el componente esté puesto, y avisa si la base rechaza un cambio. */
export function useListaAlDia(cuenta: string, alRechazar: (nombre: string | null) => void) {
  useEffect(() => motorDe(cuenta).encender(), [cuenta])
  useEffect(() => motorDe(cuenta).alRechazar(alRechazar), [cuenta, alRechazar])
}

/** Intenta subir lo pendiente antes de cerrar la sesión. */
export const subirLoPendiente = (cuenta: string) => motorDe(cuenta).sincronizar()
