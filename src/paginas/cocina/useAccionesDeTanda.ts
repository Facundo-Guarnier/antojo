import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useConfirmar } from '@/components/dialogo-confirmar'
import { toast } from '@/components/ui/sonner'
import { claves } from '@/datos/claves'
import { nuevoId, useCuenta, useEscritura, type Intento } from '@/datos/escritura'
import { invalidaLoRegistrado, registrar, type EntradaDeRegistro } from '@/datos/registros'
import { useBorrarTanda, type Tanda } from '@/datos/tandas'
import { horaEnZona, zonaDelDispositivo } from '@/lib/dia'
import { unaPorcion } from '@/paginas/cocina/porciones'
import { avisar } from '@/paginas/hoy/avisos'
import { momentoPropuesto } from '@/paginas/hoy/cuando'
import { mensajeDeFallo } from '@/paginas/hoy/mensajeDeFallo'
import { VIGENCIA_DEL_INTENTO, type AvisarRegistrado } from '@/paginas/hoy/useAccionesDeRegistro'

/** Con una red rápida, lo guardado puede volver entre los dos toques. */
const DOBLE_TOQUE = 600

/** Lo que se hace con una sobra sin abrir una hoja: comer una porción y borrarla. `dialogo` va en la pantalla. */
export function useAccionesDeTanda(avisarRegistrado: AvisarRegistrado) {
  const [dialogo, confirmar] = useConfirmar()
  const consultas = useQueryClient()
  const cuenta = useCuenta()
  const { mutateAsync: borrarDeLaBase } = useBorrarTanda()
  const { mutateAsync: registrarEnLaBase } = useEscritura(
    ({ entrada, intento }: { entrada: EntradaDeRegistro; intento: Intento }) =>
      registrar(entrada, intento),
    { invalida: invalidaLoRegistrado }
  )
  /** El candado va en la ref: dos toques seguidos llegan antes de que se vuelva a dibujar. */
  const candados = useRef(new Set<string>())
  const [ocupadas, setOcupadas] = useState<ReadonlySet<string>>(new Set())
  /** Por tanda, el que falló: la respuesta pudo perderse después de guardarlo. */
  const fallidos = useRef(new Map<string, { intento: Intento; porciones: number }>())

  /**
   * Sigue ocupada hasta que llega cuánto queda: si no, un segundo toque registraría otra. Si falló se suelta antes de
   * avisar, para que «Reintentar» ande enseguida.
   */
  async function comerUna(tanda: Tanda) {
    const { id, nombre } = tanda
    if (candados.current.has(id)) return
    candados.current.add(id)
    setOcupadas(new Set(candados.current))
    const soltar = () => {
      candados.current.delete(id)
      setOcupadas(new Set(candados.current))
    }
    const ahora = new Date()
    const fallido = fallidos.current.get(id)
    const { intento, porciones } =
      fallido && ahora.getTime() - fallido.intento.en.getTime() < VIGENCIA_DEL_INTENTO
        ? fallido
        : { intento: { id: nuevoId(), en: ahora }, porciones: unaPorcion(tanda) }
    const momento = momentoPropuesto(horaEnZona(intento.en, zonaDelDispositivo()))
    try {
      const registrado = await registrarEnLaBase({
        entrada: { tipo: 'detallado', momento, nombre, tanda_id: id, porciones },
        intento,
      })
      fallidos.current.delete(id)
      avisarRegistrado(registrado, nombre, momento)
    } catch (error) {
      fallidos.current.set(id, { intento, porciones })
      soltar()
      toast.error(`No se pudo registrar «${nombre}». ${mensajeDeFallo(error)}`, {
        action: { label: 'Reintentar', onClick: () => void comerUna(tanda) },
      })
      return
    }
    await Promise.all([
      consultas.invalidateQueries({ queryKey: claves.tandas(cuenta) }, { cancelRefetch: false }),
      new Promise((listo) => setTimeout(listo, DOBLE_TOQUE)),
    ])
    soltar()
  }

  async function borrarConfirmada(tanda: Tanda) {
    const { id, nombre } = tanda
    try {
      await borrarDeLaBase(id)
      avisar(`Borraste «${nombre}» de la heladera.`)
    } catch (error) {
      toast.error(`No se pudo borrar «${nombre}». ${mensajeDeFallo(error)}`, {
        action: { label: 'Reintentar', onClick: () => void borrarConfirmada(tanda) },
      })
    }
  }

  async function borrar(tanda: Tanda) {
    const seguro = await confirmar({
      titulo: `¿Borrar «${tanda.nombre}» de la heladera?`,
      descripcion:
        tanda.reservadas > 0
          ? 'No se puede deshacer. Lo que ya registraste queda. Lo que planeaste con ella sigue en el plan, para cocinar de nuevo.'
          : 'No se puede deshacer. Lo que ya registraste queda.',
      accion: 'Borrar',
      destructivo: true,
    })
    if (seguro) await borrarConfirmada(tanda)
  }

  return { dialogo, ocupadas, comerUna, borrar }
}
