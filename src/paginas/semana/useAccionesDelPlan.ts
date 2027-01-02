import { useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { useConfirmar } from '@/components/dialogo-confirmar'
import { toast } from '@/components/ui/sonner'
import { claves } from '@/datos/claves'
import { useCuenta } from '@/datos/escritura'
import {
  copiaDe,
  traerPlaneada,
  useBorrarDelPlan,
  useCambiarPlan,
  usePlanear,
  type AnotacionDelPlan,
  type Planeada,
} from '@/datos/plan'
import { copiarAlPlan } from '@/datos/tandas'
import { avisar } from '@/paginas/hoy/avisos'
import { mensajeDeFallo } from '@/paginas/hoy/mensajeDeFallo'
import { useCambiarConDeshacer, usePlanearConDeshacer } from '@/paginas/semana/useCambiosDelPlan'

/** Lo que se hace desde el menú de una planeada sin abrir una hoja. `dialogo` va en la pantalla. */
export function useAccionesDelPlan() {
  const [dialogo, confirmar] = useConfirmar()
  const consultas = useQueryClient()
  const cuenta = useCuenta()
  const planearConDeshacer = usePlanearConDeshacer()
  const cambiarConDeshacer = useCambiarConDeshacer()
  const { mutateAsync: planear } = usePlanear()
  const { mutateAsync: cambiar } = useCambiarPlan()
  const { mutateAsync: borrarDeLaBase } = useBorrarDelPlan()
  const enCurso = useRef(new Set<string>())

  /** De a una por planeada. Si falla, avisa y ofrece reintentar. */
  async function hacer(id: string, siFalla: string, accion: () => Promise<void>) {
    if (enCurso.current.has(id)) return
    enCurso.current.add(id)
    try {
      await accion()
    } catch (error) {
      toast.error(`${siFalla} ${mensajeDeFallo(error)}`, {
        action: { label: 'Reintentar', onClick: () => void hacer(id, siFalla, accion) },
      })
    } finally {
      enCurso.current.delete(id)
    }
  }

  function saltear(planeada: Planeada, salteada: boolean) {
    const { id, nombre } = planeada
    return hacer(id, `No se pudo cambiar «${nombre}».`, () =>
      cambiarConDeshacer(
        planeada,
        { salteada },
        salteada ? `Salteaste «${nombre}».` : `«${nombre}» volvió al plan.`
      )
    )
  }

  function duplicar(planeada: Planeada) {
    const { id, nombre, dia } = planeada
    // La misma en cada reintento: con otra, lo que ya se hubiera guardado quedaría dos veces.
    let copia: AnotacionDelPlan[] | undefined
    return hacer(id, `No se pudo duplicar «${nombre}».`, async () => {
      copia ??= await copiarAlPlan([{ planeada, dia }])
      await planearConDeshacer(
        copia,
        `Duplicaste «${nombre}».`,
        `Deshecho: queda una sola «${nombre}».`
      )
    })
  }

  function recuperar(planeada: Planeada) {
    const { id, nombre, dia, evento_id, tanda_id, salteada } = planeada
    return hacer(id, `No se pudo recuperar «${nombre}».`, async () => {
      const [nueva] = await planear([{ ...copiaDe(planeada, { dia }), evento_id, tanda_id }])
      if (salteada) {
        try {
          await cambiar({ id: nueva, salteada })
        } catch {
          // Ya está de vuelta: reintentar todo la sumaría otra vez.
          avisar(`«${nombre}» volvió al plan, pero sin la marca de salteada.`)
          return
        }
      }
      avisar(`«${nombre}» volvió al plan.`)
    })
  }

  function borrar(planeada: Planeada) {
    const { id, nombre } = planeada
    return hacer(id, `No se pudo borrar «${nombre}».`, async () => {
      // Recién pedida: si se comió desde otro dispositivo, acá todavía figura planeada.
      const actual = (await traerPlaneada(id)) ?? planeada
      if (actual.registro) {
        // Al borrarla se pierde a qué registro correspondía, y eso no se puede rehacer.
        const seguro = await confirmar({
          titulo: `¿Borrar «${nombre}» del plan?`,
          descripcion: 'Lo que registraste queda. Del plan no se puede recuperar.',
          accion: 'Borrar',
          destructivo: true,
        })
        if (!seguro) {
          void consultas.invalidateQueries({ queryKey: claves.plan(cuenta) })
          return
        }
      }
      await borrarDeLaBase(id)
      avisar(
        `Borraste «${nombre}» del plan.`,
        actual.registro
          ? undefined
          : { action: { label: 'Deshacer', onClick: () => void recuperar(actual) } }
      )
    })
  }

  return { dialogo, saltear, duplicar, borrar }
}
