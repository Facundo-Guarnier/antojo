import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { toast } from '@/components/ui/sonner'
import { claves } from '@/datos/claves'
import { nuevoId, useCuenta, useEscritura, type Intento } from '@/datos/escritura'
import { entradaDesdePlan, entradaSinTanda, useCambiarPlan, type Planeada } from '@/datos/plan'
import {
  invalidaLoRegistrado,
  registrar,
  sinTandaQueAlcance,
  type EntradaDeRegistro,
  type Momento,
  type Registrado,
} from '@/datos/registros'
import { zonaDelDispositivo } from '@/lib/dia'
import { avisar } from '@/paginas/hoy/avisos'
import { mensajeDeFallo } from '@/paginas/hoy/mensajeDeFallo'
import { horaDeConfirmar } from '@/paginas/hoy/planeadas'
import { VIGENCIA_DEL_INTENTO, type AvisarRegistrado } from '@/paginas/hoy/useAccionesDeRegistro'

/** Lo que se responde de una comida planeada sin abrir una hoja. Cada una, de a una respuesta por vez. */
export function useAccionesDelPlan(avisarRegistrado: AvisarRegistrado) {
  const consultas = useQueryClient()
  const cuenta = useCuenta()
  const { mutateAsync: cambiar } = useCambiarPlan()
  const { mutateAsync: registrarEnLaBase } = useEscritura(
    ({ entrada, intento }: { entrada: EntradaDeRegistro; intento: Intento }) =>
      registrar(entrada, intento),
    { invalida: invalidaLoRegistrado }
  )
  /** El candado va en la ref: dos toques seguidos llegan antes de que se vuelva a dibujar. */
  const candados = useRef(new Set<string>())
  const [ocupadas, setOcupadas] = useState<ReadonlySet<string>>(new Set())
  /** Por planeada, el que falló: la respuesta pudo perderse después de guardarlo. */
  const fallidos = useRef(new Map<string, { intento: Intento; porciones: number }>())

  /**
   * Sigue ocupada hasta que llega el plan nuevo: si no, por un instante se podría responder otra vez. Si falló se suelta
   * antes de avisar, para que «Reintentar» ande enseguida.
   */
  async function deAUna(
    id: string,
    responder: () => Promise<void>,
    siFalla: (error: unknown) => void
  ) {
    if (candados.current.has(id)) return
    candados.current.add(id)
    setOcupadas(new Set(candados.current))
    const soltar = () => {
      candados.current.delete(id)
      setOcupadas(new Set(candados.current))
    }
    try {
      await responder()
    } catch (error) {
      soltar()
      siFalla(error)
      return
    }
    await consultas.invalidateQueries({ queryKey: claves.plan(cuenta) }, { cancelRefetch: false })
    soltar()
  }

  const yaTenia = ({ nombre }: Planeada) =>
    avisar(`«${nombre}» ya tenía un registro: quedó el que estaba.`)

  /** `entrada`: lo que se registra, si no es lo planeado tal cual. */
  function comi(planeada: Planeada, entrada = entradaDesdePlan(planeada)) {
    const { id, nombre, momento, porciones } = planeada
    const ahora = new Date()
    const fallido = fallidos.current.get(id)
    // Con otra cantidad es otro intento: si aquel se guardó, hay que decir que quedó el que estaba.
    const intento =
      fallido?.porciones === porciones &&
      ahora.getTime() - fallido.intento.en.getTime() < VIGENCIA_DEL_INTENTO
        ? fallido.intento
        : { id: nuevoId(), en: ahora }
    return deAUna(
      id,
      async () => {
        const zona = zonaDelDispositivo()
        const registrado = await registrarEnLaBase({
          entrada: {
            ...entrada,
            comido_en: horaDeConfirmar(planeada, intento.en, zona),
            zona,
          },
          intento,
        })
        fallidos.current.delete(id)
        // Otro `id` es de otro dispositivo: ofrecer «Deshacer» borraría lo que se cargó allá.
        if (registrado.id === intento.id) avisarRegistrado(registrado, nombre, momento, true)
        else yaTenia(planeada)
      },
      (error) => {
        fallidos.current.set(id, { intento, porciones })
        if (planeada.tanda && sinTandaQueAlcance(error)) {
          toast.error(`«${nombre}» no se registró: ya no alcanza lo que queda en la heladera.`, {
            action: {
              label: 'Registrar igual',
              onClick: () => void comi(planeada, entradaSinTanda(planeada)),
            },
          })
          return
        }
        toast.error(`No se pudo registrar «${nombre}». ${mensajeDeFallo(error)}`, {
          action: { label: 'Reintentar', onClick: () => void comi(planeada, entrada) },
        })
      }
    )
  }

  /** Lo que se registró desde la hoja en lugar de la planeada. */
  function avisarOtraCosa(
    planeada: Planeada,
    registrado: Registrado,
    nombre: string,
    momento: Momento
  ) {
    if (registrado.repetido) yaTenia(planeada)
    else avisarRegistrado(registrado, nombre, momento, true)
  }

  function avisarQueNoCambio({ nombre }: Planeada, error: unknown, reintentar: () => void) {
    toast.error(`No se pudo cambiar «${nombre}». ${mensajeDeFallo(error)}`, {
      action: { label: 'Reintentar', onClick: reintentar },
    })
  }

  const noSaltee = (planeada: Planeada) =>
    deAUna(
      planeada.id,
      () => cambiar({ id: planeada.id, salteada: false }),
      (error) => avisarQueNoCambio(planeada, error, () => void noSaltee(planeada))
    )

  /** Sin candado: el aviso se puede tocar mientras todavía se está actualizando el plan. */
  async function deshacerSalteo(planeada: Planeada) {
    try {
      await cambiar({ id: planeada.id, salteada: false })
    } catch (error) {
      avisarQueNoCambio(planeada, error, () => void deshacerSalteo(planeada))
    }
  }

  const saltee = (planeada: Planeada) =>
    deAUna(
      planeada.id,
      async () => {
        await cambiar({ id: planeada.id, salteada: true })
        avisar(`«${planeada.nombre}» quedó como salteada.`, {
          action: { label: 'Deshacer', onClick: () => void deshacerSalteo(planeada) },
        })
      },
      (error) => avisarQueNoCambio(planeada, error, () => void saltee(planeada))
    )

  return { ocupadas, comi, saltee, noSaltee, avisarOtraCosa }
}
