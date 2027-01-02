import { useState } from 'react'
import { escribirCantidad } from '@/components/alimentos/cantidades'
import { useConfirmar } from '@/components/dialogo-confirmar'
import type { Comida } from '@/datos/comidas'
import type { Planeada } from '@/datos/plan'
import type { Tamano } from '@/datos/registros'
import type { Tanda } from '@/datos/tandas'
import { escribirNumero } from '@/paginas/cocina/porciones'
import { ESTIMACION_VACIA, type Estimacion } from '@/paginas/hoy/estimacion'
import { Hoja } from '@/paginas/hoy/Hoja'
import { tienePorciones } from '@/paginas/hoy/planeadas'
import { A_OJO, QueComida } from '@/paginas/semana/QueComida'
import { useCambiarConDeshacer, type Cambios } from '@/paginas/semana/useCambiosDelPlan'
import { useGuardadoDeHoja } from '@/paginas/semana/useGuardadoDeHoja'

interface Props {
  planeada: Planeada
  origen: HTMLElement | null
}

/** Cambiar una planeada por otra, o corregir la que se escribió. El día y el momento se cambian con «Mover». */
export function HojaDeCambiar({ planeada, origen }: Props) {
  const { nombre, momento, comida_id, tanda_id, porciones, tamano, kcal } = planeada
  const aOjo = comida_id === null && tanda_id === null
  const deReceta = tienePorciones(planeada)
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
  const [textoDePorciones, setTextoDePorciones] = useState(() => escribirNumero(porciones))
  const [dialogo, confirmar] = useConfirmar()
  const { guardando, error, setError, guardar, yaSeMando, alCerrar } = useGuardadoDeHoja()
  const cambiar = useCambiarConDeshacer()

  const hayCambios =
    JSON.stringify(estimacion) !== JSON.stringify(original) ||
    (deReceta && textoDePorciones !== escribirNumero(porciones))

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

  async function porOtra(
    clave: string,
    que: Required<Pick<Cambios, 'comida_id' | 'tanda_id' | 'porciones'>> & { nombre: string }
  ) {
    const esLaMisma = que.comida_id === comida_id && que.tanda_id === tanda_id
    if (esLaMisma && que.porciones === porciones) return terminar()
    const hecho =
      que.nombre === nombre ? 'Cambios guardados.' : `Cambiaste «${nombre}» por «${que.nombre}».`
    const listo = await guardar(clave, `No se pudo cambiar «${nombre}».`, () =>
      cambiar(planeada, { ...que, tamano: null, kcal: null }, hecho)
    )
    if (listo) terminar()
  }

  const porReceta = ({ id, nombre }: Comida, cuantas: number) =>
    porOtra(id, { nombre, comida_id: id, tanda_id: null, porciones: cuantas })
  const porSobra = ({ id, nombre, comida_id }: Tanda, cuantas: number) =>
    porOtra(id, { nombre, comida_id, tanda_id: id, porciones: cuantas })

  async function porAOjo(leida: { nombre: string; tamano: Tamano | null; kcal: number | null }) {
    if (aOjo && !hayCambios) return terminar()
    const cambios = {
      ...leida,
      comida_id: null,
      ...(aOjo ? {} : { tanda_id: null, porciones: 1 }),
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
          actual={tanda_id ?? comida_id}
          textoDePorciones={textoDePorciones}
          onTextoDePorciones={(t) => {
            setTextoDePorciones(t)
            setError(null)
          }}
          porciones={porciones}
          arranca={aOjo ? 'a-ojo' : deReceta ? 'recetas' : 'habituales'}
          accion={{ quieta: 'Guardar', ocupada: 'Guardando…' }}
          onHabitual={(elegida) => void porReceta(elegida, 1)}
          onReceta={(receta, cuantas) => void porReceta(receta, cuantas)}
          onSobra={(tanda, cuantas) => void porSobra(tanda, cuantas)}
          onGuardarPorciones={
            deReceta
              ? (cuantas) =>
                  void porOtra(tanda_id ?? comida_id ?? A_OJO, {
                    ...{ nombre, comida_id, tanda_id },
                    porciones: cuantas,
                  })
              : undefined
          }
          onAOjo={(leida) => void porAOjo(leida)}
        />
      </Hoja>
      {dialogo}
    </>
  )
}
