import { useState } from 'react'
import type { Momento } from '@/datos/registros'
import type { Tanda } from '@/datos/tandas'
import { diaDeHoy, horaEnZona, zonaDelDispositivo } from '@/lib/dia'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'
import {
  describirTanda,
  escribirNumero,
  leerPorcionesDe,
  unaPorcion,
} from '@/paginas/cocina/porciones'
import { SelectorDePorciones } from '@/paginas/cocina/SelectorDePorciones'
import { momentoPropuesto } from '@/paginas/hoy/cuando'
import { Hoja } from '@/paginas/hoy/Hoja'
import { PieDeHoja } from '@/paginas/semana/PieDeHoja'
import { SelectorDeDias } from '@/paginas/semana/SelectorDeDias'
import { SelectorDeMomento } from '@/paginas/semana/SelectorDeMomento'
import { nombreDelDiaPlaneado } from '@/paginas/semana/semanaDeLaVista'
import { usePlanearConDeshacer } from '@/paginas/semana/useCambiosDelPlan'
import { useGuardadoDeHoja } from '@/paginas/semana/useGuardadoDeHoja'

interface Props {
  tanda: Tanda
  origen: HTMLElement | null
}

/** Planear porciones de algo ya cocinado. Nace abierta y se cierra sola. */
export function HojaDePlanearSobra({ tanda, origen }: Props) {
  const { id, nombre, comida_id } = tanda
  const [hoy] = useState(() => diaDeHoy())
  const [abierta, setAbierta] = useState(true)
  const [dia, setDia] = useState(hoy)
  const [momento, setMomento] = useState<Momento>(() =>
    momentoPropuesto(horaEnZona(new Date(), zonaDelDispositivo()))
  )
  const [texto, setTexto] = useState(() => escribirNumero(unaPorcion(tanda)))
  const { guardando, error, setError, guardar, alCerrar } = useGuardadoDeHoja()
  const planear = usePlanearConDeshacer()
  const leidas = leerPorcionesDe(tanda, texto)

  function terminar() {
    alCerrar()
    setAbierta(false)
  }

  async function agregar() {
    if (leidas.error !== undefined) {
      setError('Revisá cuántas porciones.')
      return
    }
    const donde = `${nombreDelDiaPlaneado(dia, hoy)}, ${ETIQUETA_DEL_MOMENTO[momento].toLowerCase()}`
    const listo = await guardar('planear', `No se pudo planear «${nombre}».`, () =>
      planear(
        [{ dia, momento, nombre, comida_id, tanda_id: id, porciones: leidas.valor }],
        `Planeaste «${nombre}» (${donde}).`,
        `Deshecho: «${nombre}» ya no está en el plan.`
      )
    )
    if (listo) terminar()
  }

  return (
    <Hoja
      abierta={abierta}
      hayCambios={() => false}
      onCerrar={terminar}
      origen={origen}
      titulo={`Planear «${nombre}»`}
    >
      <SelectorDePorciones
        etiqueta="Cuántas porciones"
        apoyo={`${describirTanda(tanda)}.`}
        texto={texto}
        error={leidas.error}
        onTexto={(t) => {
          setTexto(t)
          setError(null)
        }}
      />
      <SelectorDeMomento momento={momento} onMomento={setMomento} />
      <SelectorDeDias
        etiqueta="Día"
        desde={hoy}
        hoy={hoy}
        elegidos={[dia]}
        onElegidos={([elegido]) => setDia(elegido)}
      />
      <PieDeHoja
        error={error}
        ocupada={guardando !== null}
        accion={{ quieta: 'Planear', ocupada: 'Planeando…' }}
        onAccion={() => void agregar()}
      />
    </Hoja>
  )
}
