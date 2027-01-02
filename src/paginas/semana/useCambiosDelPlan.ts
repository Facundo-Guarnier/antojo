import { toast } from '@/components/ui/sonner'
import { ErrorDeDatos } from '@/datos/cliente'
import {
  useBorrarDelPlan,
  useCambiarPlan,
  usePlanear,
  type AnotacionDelPlan,
  type CambiosDelPlan,
  type Planeada,
} from '@/datos/plan'
import { avisar } from '@/paginas/hoy/avisos'
import { mensajeDeFallo } from '@/paginas/hoy/mensajeDeFallo'

const yaNoEsta = (error: unknown) => error instanceof ErrorDeDatos && error.motivo === 'no_existe'

/** Planea y avisa con «Deshacer», que saca todo lo que se sumó. Si falla, tira. */
export function usePlanearConDeshacer() {
  const { mutateAsync: planear } = usePlanear()
  const { mutateAsync: borrar } = useBorrarDelPlan()

  async function sacar(ids: readonly string[], deshecho: string) {
    const resultados = await Promise.allSettled(ids.map((id) => borrar(id)))
    const quedan: string[] = []
    let error: unknown
    resultados.forEach((r, i) => {
      if (r.status === 'fulfilled' || yaNoEsta(r.reason)) return
      quedan.push(ids[i])
      error = r.reason
    })
    if (quedan.length === 0) {
      avisar(deshecho)
      return
    }
    const cuantas = quedan.length === 1 ? 'queda 1 comida' : `quedan ${quedan.length} comidas`
    toast.error(`No se pudo deshacer: ${cuantas} sin sacar. ${mensajeDeFallo(error)}`, {
      action: { label: 'Reintentar', onClick: () => void sacar(quedan, deshecho) },
    })
  }

  return async (anotaciones: readonly AnotacionDelPlan[], hecho: string, deshecho: string) => {
    const ids = await planear(anotaciones)
    avisar(hecho, { action: { label: 'Deshacer', onClick: () => void sacar(ids, deshecho) } })
  }
}

export type Cambios = Omit<CambiosDelPlan, 'id'>

/** Cambia una planeada y avisa con «Deshacer», que la deja como estaba. Si falla, tira. */
export function useCambiarConDeshacer() {
  const { mutateAsync: cambiar } = useCambiarPlan()

  async function volver(antes: CambiosDelPlan, nombre: string) {
    try {
      await cambiar(antes)
      avisar(`Deshecho: «${nombre}» quedó como estaba.`)
    } catch (error) {
      toast.error(`No se pudo deshacer. ${mensajeDeFallo(error)}`, {
        action: { label: 'Reintentar', onClick: () => void volver(antes, nombre) },
      })
    }
  }

  return async (planeada: Planeada, cambios: Cambios, hecho: string) => {
    const { id, nombre, dia, momento, comida_id, tanda_id, porciones } = planeada
    const { tamano, kcal, evento_id, salteada } = planeada
    const original: Cambios = {
      ...{ nombre, dia, momento, comida_id, tanda_id, porciones },
      ...{ tamano, kcal, evento_id, salteada },
    }
    // Solo lo que se tocó: lo demás pudo cambiar mientras tanto.
    const antes = Object.fromEntries(Object.entries(original).filter(([campo]) => campo in cambios))
    await cambiar({ id, ...cambios })
    avisar(hecho, {
      action: { label: 'Deshacer', onClick: () => void volver({ id, ...antes }, nombre) },
    })
  }
}
