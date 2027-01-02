import { useRef, useState } from 'react'
import { useConfirmar } from '@/components/dialogo-confirmar'
import { toast } from '@/components/ui/sonner'
import { traerPlan, type AnotacionDelPlan } from '@/datos/plan'
import { copiarAlPlan } from '@/datos/tandas'
import { sumarDias } from '@/lib/dia'
import { cerrarAvisos } from '@/paginas/hoy/avisos'
import { mensajeDeFallo } from '@/paginas/hoy/mensajeDeFallo'
import { usePlanearConDeshacer } from '@/paginas/semana/useCambiosDelPlan'

const contar = (n: number) => (n === 1 ? '1 comida' : `${n} comidas`)

/** Repite en una semana lo planeado en la anterior, sin eventos ni estado: todo o nada. */
export function useCopiarLaSemanaAnterior(lunes: string) {
  const [dialogo, confirmar] = useConfirmar()
  const planear = usePlanearConDeshacer()
  const candado = useRef(false)
  const [copiando, setCopiando] = useState(false)

  async function deAUna(accion: () => Promise<void>) {
    if (candado.current) return
    candado.current = true
    setCopiando(true)
    try {
      await accion()
    } catch (error) {
      toast.error(`No se copió nada. ${mensajeDeFallo(error)}`, {
        action: { label: 'Reintentar', onClick: () => void deAUna(accion) },
      })
    } finally {
      candado.current = false
      setCopiando(false)
    }
  }

  const guardar = (anotaciones: AnotacionDelPlan[]) =>
    planear(
      anotaciones,
      `Copiaste ${contar(anotaciones.length)} de la semana anterior.`,
      'Deshecho: se sacó lo que se había copiado.'
    )

  function copiar() {
    cerrarAvisos()
    return deAUna(async () => {
      // Las dos recién pedidas: en otro dispositivo pudo cambiar cualquiera.
      const [anteriores, actuales] = await Promise.all([
        traerPlan(sumarDias(lunes, -7), sumarDias(lunes, -1)),
        traerPlan(lunes, sumarDias(lunes, 6)),
      ])
      if (anteriores.length === 0) {
        toast('La semana anterior no tiene nada planeado.')
        return
      }
      if (actuales.length > 0) {
        const sumar = await confirmar({
          titulo: '¿Sumar lo de la semana anterior?',
          descripcion: `Esta semana ya tiene ${contar(actuales.length)} en el plan. Quedan como están, y se suman ${contar(anteriores.length)} de la anterior.`,
          accion: 'Sumar',
        })
        if (!sumar) return
      }
      await guardar(
        await copiarAlPlan(anteriores.map((p) => ({ planeada: p, dia: sumarDias(p.dia, 7) })))
      )
    })
  }

  return { dialogo, copiando, copiar }
}
