import { useState } from 'react'
import { copiaDe, type Planeada } from '@/datos/plan'
import { diaDeHoy } from '@/lib/dia'
import { lunesDe } from '@/lib/semana'
import { Hoja } from '@/paginas/hoy/Hoja'
import { PieDeHoja } from '@/paginas/semana/PieDeHoja'
import { SelectorDeDias } from '@/paginas/semana/SelectorDeDias'
import { enumerarDias } from '@/paginas/semana/semanaDeLaVista'
import { usePlanearConDeshacer } from '@/paginas/semana/useCambiosDelPlan'
import { useGuardadoDeHoja } from '@/paginas/semana/useGuardadoDeHoja'

interface Props {
  planeada: Planeada
  origen: HTMLElement | null
}

/** Repetir una planeada en uno o varios días, en el mismo momento. */
export function HojaDeCopiar({ planeada, origen }: Props) {
  const { nombre, dia } = planeada
  const [hoy] = useState(() => diaDeHoy())
  const [abierta, setAbierta] = useState(true)
  const [dias, setDias] = useState<string[]>([])
  const { guardando, error, setError, guardar, alCerrar } = useGuardadoDeHoja()
  const planear = usePlanearConDeshacer()

  function terminar() {
    alCerrar()
    setAbierta(false)
  }

  async function copiar() {
    if (dias.length === 0) {
      setError('Elegí al menos un día.')
      return
    }
    const listo = await guardar('copiar', `No se pudo copiar «${nombre}».`, () =>
      planear(
        [...dias].sort().map((d) => copiaDe(planeada, { dia: d })),
        `Copiaste «${nombre}»: ${enumerarDias(dias)}.`,
        `Deshecho: se sacó lo que se había copiado de «${nombre}».`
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
      titulo={`Copiar «${nombre}»`}
    >
      <SelectorDeDias
        etiqueta="A qué días"
        // Lo de una semana que ya pasó se copia, casi siempre, a la actual.
        desde={lunesDe(dia) < lunesDe(hoy) ? hoy : dia}
        hoy={hoy}
        varios
        menos={dia}
        elegidos={dias}
        onElegidos={(nuevos) => {
          setDias(nuevos)
          setError(null)
        }}
      />
      <p role="status" className="text-m3-body-md text-on-surface-variant">
        {dias.length === 0 ? 'Podés elegir varios.' : `Elegiste ${enumerarDias(dias)}.`}
      </p>
      <PieDeHoja
        error={error}
        ocupada={guardando !== null}
        accion={{ quieta: 'Copiar', ocupada: 'Copiando…' }}
        onAccion={() => void copiar()}
      />
    </Hoja>
  )
}
