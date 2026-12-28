import { useState } from 'react'
import { escribirCantidad } from '@/components/alimentos/cantidades'
import { useConfirmar } from '@/components/dialogo-confirmar'
import type { Comida } from '@/datos/comidas'
import type { Planeada } from '@/datos/plan'
import type { Tamano } from '@/datos/registros'
import { ESTIMACION_VACIA, type Estimacion } from '@/paginas/hoy/estimacion'
import { Hoja } from '@/paginas/hoy/Hoja'
import { A_OJO, QueComida } from '@/paginas/semana/QueComida'
import { useCambiarConDeshacer } from '@/paginas/semana/useCambiosDelPlan'
import { useGuardadoDeHoja } from '@/paginas/semana/useGuardadoDeHoja'

interface Props {
  planeada: Planeada
  origen: HTMLElement | null
}

/** Cambiar una planeada por otra, o corregir la que se escribió. El día y el momento se cambian con «Mover». */
export function HojaDeCambiar({ planeada, origen }: Props) {
  const { nombre, momento, comida_id, tamano, kcal } = planeada
  const aOjo = comida_id === null
  const [abierta, setAbierta] = useState(true)
  const [original] = useState<Estimacion>(() =>
    aOjo
      ? {
          nombre,
          tamano,
          kcal: kcal === null ? '' : escribirCantidad(Math.round(kcal * 100) / 100),
        }
      : ESTIMACION_VACIA
  )
  const [estimacion, setEstimacion] = useState(original)
  const [dialogo, confirmar] = useConfirmar()
  const { guardando, error, setError, guardar, yaSeMando, alCerrar } = useGuardadoDeHoja()
  const cambiar = useCambiarConDeshacer()

  const hayCambios = JSON.stringify(estimacion) !== JSON.stringify(original)

  function terminar() {
    alCerrar()
    setAbierta(false)
  }

  async function cerrar() {
    if (hayCambios && !yaSeMando()) {
      const descartar = await confirmar({
        titulo: '¿Salir sin guardar los cambios?',
        descripcion: `«${nombre}» queda como estaba.`,
        accion: 'Salir sin guardar',
        cancelar: 'Seguir editando',
      })
      if (!descartar) return
    }
    terminar()
  }

  async function porHabitual(comida: Comida) {
    if (comida.id === comida_id) return terminar()
    const cambios = { nombre: comida.nombre, comida_id: comida.id, tamano: null, kcal: null }
    const listo = await guardar(comida.id, `No se pudo cambiar «${nombre}».`, () =>
      cambiar(planeada, cambios, `Cambiaste «${nombre}» por «${comida.nombre}».`)
    )
    if (listo) terminar()
  }

  async function porAOjo(leida: { nombre: string; tamano: Tamano | null; kcal: number | null }) {
    if (aOjo && !hayCambios) return terminar()
    const cambios = {
      ...leida,
      comida_id: null,
      // Sin tocar las calorías queda el valor exacto, no el que entra en el campo.
      kcal: aOjo && estimacion.kcal === original.kcal ? kcal : leida.kcal,
    }
    const listo = await guardar(A_OJO, 'No se pudieron guardar los cambios.', () =>
      cambiar(planeada, cambios, 'Cambios guardados.')
    )
    if (listo) terminar()
  }

  return (
    <>
      <Hoja
        abierta={abierta}
        hayCambios={() => hayCambios && !yaSeMando()}
        onCerrar={() => void cerrar()}
        origen={origen}
        titulo={`Editar «${nombre}»`}
      >
        <QueComida
          momento={momento}
          guardando={guardando}
          error={error}
          onSinError={() => setError(null)}
          estimacion={estimacion}
          onEstimacion={setEstimacion}
          actual={comida_id}
          arrancaAOjo={aOjo}
          accion={{ quieta: 'Guardar', ocupada: 'Guardando…' }}
          onHabitual={(comida) => void porHabitual(comida)}
          onAOjo={(leida) => void porAOjo(leida)}
        />
      </Hoja>
      {dialogo}
    </>
  )
}
