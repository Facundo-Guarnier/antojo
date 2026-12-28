import { useRef } from 'react'
import { useConfirmar } from '@/components/dialogo-confirmar'
import { toast } from '@/components/ui/sonner'
import { nuevoId, type Intento } from '@/datos/escritura'
import {
  useBorrarRegistro,
  useRepetirRegistro,
  type Momento,
  type Registrado,
  type Registro,
} from '@/datos/registros'
import { horaEnZona, zonaDelDispositivo } from '@/lib/dia'
import { avisar } from '@/paginas/hoy/avisos'
import { momentoPropuesto } from '@/paginas/hoy/cuando'
import { nombreDelDia } from '@/paginas/hoy/diaDeLaVista'
import { mensajeDeFallo } from '@/paginas/hoy/mensajeDeFallo'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'

/** Cuánto vale un «Repetir ahora» que falló: tocarlo de nuevo enseguida es un reintento, y más tarde es otra comida. */
export const VIGENCIA_DEL_INTENTO = 5 * 60_000

/** `delPlan`: resolvió una comida planeada, que al deshacer vuelve a quedar sin responder. */
export type AvisarRegistrado = (
  registrado: Registrado,
  nombre: string,
  momento: Momento,
  delPlan?: boolean
) => void

interface Repeticion {
  intento: Intento
  momento: Momento
}

/** Lo que se hace desde la lista sin abrir una hoja: repetir, borrar y deshacer. `dialogo` va en la pantalla. */
export function useAccionesDeRegistro(hoy: string) {
  const [dialogo, confirmar] = useConfirmar()
  const { mutateAsync: borrarEnLaBase } = useBorrarRegistro()
  const { mutateAsync: repetirEnLaBase } = useRepetirRegistro()
  const repitiendo = useRef(new Set<string>())
  /** Por registro, el que falló: la respuesta pudo perderse después de guardarlo. */
  const fallidas = useRef(new Map<string, Repeticion>())

  async function deshacer(id: string, nombre: string, delPlan: boolean) {
    try {
      await borrarEnLaBase(id)
      avisar(
        delPlan
          ? `Deshecho: «${nombre}» ya no está y lo planeado vuelve a quedar sin responder.`
          : `Deshecho: «${nombre}» ya no está.`
      )
    } catch (error) {
      toast.error(`No se pudo deshacer: «${nombre}» sigue registrado. ${mensajeDeFallo(error)}`)
    }
  }

  const avisarRegistrado: AvisarRegistrado = ({ id, dia }, nombre, momento, delPlan = false) => {
    const donde = `${nombreDelDia(dia, hoy)}, ${ETIQUETA_DEL_MOMENTO[momento].toLowerCase()}`
    avisar(`Registraste «${nombre}» (${donde}).`, {
      action: { label: 'Deshacer', onClick: () => void deshacer(id, nombre, delPlan) },
    })
  }

  function repetir(registro: Registro) {
    const en = new Date()
    const fallida = fallidas.current.get(registro.id)
    if (fallida && en.getTime() - fallida.intento.en.getTime() < VIGENCIA_DEL_INTENTO) {
      return repetirCon(registro, fallida)
    }
    const momento = momentoPropuesto(horaEnZona(en, zonaDelDispositivo()))
    return repetirCon(registro, { intento: { id: nuevoId(), en }, momento })
  }

  async function repetirCon(registro: Registro, repeticion: Repeticion) {
    if (repitiendo.current.has(registro.id)) return
    repitiendo.current.add(registro.id)
    const { momento } = repeticion
    try {
      const registrado = await repetirEnLaBase({ registro, ...repeticion })
      fallidas.current.delete(registro.id)
      avisarRegistrado(registrado, registro.nombre, momento)
    } catch (error) {
      fallidas.current.set(registro.id, repeticion)
      toast.error(`No se pudo repetir «${registro.nombre}». ${mensajeDeFallo(error)}`, {
        action: { label: 'Reintentar', onClick: () => void repetirCon(registro, repeticion) },
      })
    } finally {
      repitiendo.current.delete(registro.id)
    }
  }

  async function borrarSinPreguntar(registro: Registro) {
    try {
      await borrarEnLaBase(registro.id)
      avisar(`Borraste «${registro.nombre}».`)
    } catch (error) {
      toast.error(`No se pudo borrar «${registro.nombre}». ${mensajeDeFallo(error)}`, {
        action: { label: 'Reintentar', onClick: () => void borrarSinPreguntar(registro) },
      })
    }
  }

  async function borrar(registro: Registro) {
    const seguro = await confirmar({
      titulo: `¿Borrar «${registro.nombre}»?`,
      descripcion: 'Se saca de este día y no se puede recuperar.',
      accion: 'Borrar',
      destructivo: true,
    })
    if (seguro) await borrarSinPreguntar(registro)
  }

  return { dialogo, avisarRegistrado, repetir, borrar }
}
