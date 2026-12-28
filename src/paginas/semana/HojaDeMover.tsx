import { useState } from 'react'
import type { Planeada } from '@/datos/plan'
import { diaDeHoy } from '@/lib/dia'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'
import { Hoja } from '@/paginas/hoy/Hoja'
import { PieDeHoja } from '@/paginas/semana/PieDeHoja'
import { SelectorDeDias } from '@/paginas/semana/SelectorDeDias'
import { SelectorDeMomento } from '@/paginas/semana/SelectorDeMomento'
import { enumerarDias, nombreDelDiaPlaneado } from '@/paginas/semana/semanaDeLaVista'
import { useCambiarConDeshacer } from '@/paginas/semana/useCambiosDelPlan'
import { useGuardadoDeHoja } from '@/paginas/semana/useGuardadoDeHoja'

interface Props {
  planeada: Planeada
  origen: HTMLElement | null
}

/** Pasar una planeada a otro día, a otro momento o a los dos. */
export function HojaDeMover({ planeada, origen }: Props) {
  const { nombre } = planeada
  const [hoy] = useState(() => diaDeHoy())
  const [abierta, setAbierta] = useState(true)
  const [dia, setDia] = useState(planeada.dia)
  const [momento, setMomento] = useState(planeada.momento)
  const { guardando, error, guardar, alCerrar } = useGuardadoDeHoja()
  const cambiar = useCambiarConDeshacer()

  function terminar() {
    alCerrar()
    setAbierta(false)
  }

  async function mover() {
    if (dia === planeada.dia && momento === planeada.momento) return terminar()
    const cambios = {
      dia,
      momento,
      // Quien la mueve piensa comerla.
      salteada: false,
      // El evento es del día de antes.
      ...(dia === planeada.dia ? {} : { evento_id: null }),
    }
    const donde = `${nombreDelDiaPlaneado(dia, hoy)}, ${ETIQUETA_DEL_MOMENTO[momento].toLowerCase()}`
    const listo = await guardar('mover', `No se pudo mover «${nombre}».`, () =>
      cambiar(planeada, cambios, `Moviste «${nombre}» (${donde}).`)
    )
    if (listo) terminar()
  }

  return (
    <Hoja
      abierta={abierta}
      hayCambios={() => false}
      onCerrar={terminar}
      origen={origen}
      titulo={`Mover «${nombre}»`}
    >
      <SelectorDeMomento momento={momento} onMomento={setMomento} />
      <SelectorDeDias
        etiqueta="Día"
        desde={planeada.dia}
        hoy={hoy}
        elegidos={[dia]}
        onElegidos={([elegido]) => setDia(elegido)}
      />
      <p role="status" className="text-m3-body-md text-on-surface-variant">
        {`Elegiste ${enumerarDias([dia])}.`}
      </p>
      <PieDeHoja
        error={error}
        ocupada={guardando !== null}
        accion={{ quieta: 'Mover', ocupada: 'Moviendo…' }}
        onAccion={() => void mover()}
      />
    </Hoja>
  )
}
