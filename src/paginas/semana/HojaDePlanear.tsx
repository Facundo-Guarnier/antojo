import { CalendarPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useConfirmar } from '@/components/dialogo-confirmar'
import { Button } from '@/components/ui/button'
import type { AnotacionDelPlan } from '@/datos/plan'
import type { Momento } from '@/datos/registros'
import { diaDeHoy, horaEnZona, zonaDelDispositivo } from '@/lib/dia'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'
import { momentoPropuesto } from '@/paginas/hoy/cuando'
import { ESTIMACION_VACIA } from '@/paginas/hoy/estimacion'
import { Hoja } from '@/paginas/hoy/Hoja'
import { A_OJO, QueComida } from '@/paginas/semana/QueComida'
import { SelectorDeMomento } from '@/paginas/semana/SelectorDeMomento'
import { nombreDelDiaPlaneado } from '@/paginas/semana/semanaDeLaVista'
import { usePlanearConDeshacer } from '@/paginas/semana/useCambiosDelPlan'
import { useGuardadoDeHoja } from '@/paginas/semana/useGuardadoDeHoja'

interface Props {
  dia: string
  /** El que se propone. Se puede cambiar. */
  momento?: Momento
  /** El evento para el que se planea. Sin él, la hoja ofrece crear uno ese día. */
  evento_id?: string | null
  /** El botón que la abrió: al cerrar vuelve ahí el foco. */
  origen: HTMLElement | null
  /** Se cerró, se haya planeado algo o no. */
  onCerrada?: () => void
}

/**
 * Planear una comida para un día. Nace abierta y se cierra sola: para abrirla otra vez se monta con otra `key`, así cada vez
 * arranca vacía. Avisa ella misma, con «Deshacer».
 */
export function HojaDePlanear({
  dia,
  momento: propuesto,
  evento_id = null,
  origen,
  onCerrada,
}: Props) {
  const [hoy] = useState(() => diaDeHoy())
  const [abierta, setAbierta] = useState(true)
  const [irAlEvento, setIrAlEvento] = useState(false)
  const [momento, setMomento] = useState<Momento>(
    () =>
      propuesto ??
      (dia === hoy ? momentoPropuesto(horaEnZona(new Date(), zonaDelDispositivo())) : 'almuerzo')
  )
  const [estimacion, setEstimacion] = useState(ESTIMACION_VACIA)
  const [porciones, setPorciones] = useState('1')
  const [dialogo, confirmar] = useConfirmar()
  const { guardando, error, setError, guardar, yaSeMando, alCerrar } = useGuardadoDeHoja()
  const planear = usePlanearConDeshacer()
  const navegar = useNavigate()

  const hayAlgoEscrito = estimacion.nombre.trim() !== '' || estimacion.kcal !== ''

  function terminar() {
    alCerrar()
    setAbierta(false)
    onCerrada?.()
  }

  /** Falso si se eligió seguir. */
  async function sePuedeSalir(): Promise<boolean> {
    if (!hayAlgoEscrito || yaSeMando()) return true
    return confirmar({
      titulo: '¿Salir sin planear?',
      descripcion: 'Se pierde lo que escribiste en esta hoja.',
      accion: 'Salir sin planear',
      cancelar: 'Seguir escribiendo',
    })
  }

  // La hoja abierta ataja cualquier cambio de pantalla: primero se cierra y recién después se navega.
  useEffect(() => {
    if (irAlEvento && !abierta) void navegar(`/eventos/nuevo?dia=${dia}`)
  }, [irAlEvento, abierta, navegar, dia])

  async function agregar(clave: string, que: Omit<AnotacionDelPlan, 'dia' | 'momento'>) {
    const donde = `${nombreDelDiaPlaneado(dia, hoy)}, ${ETIQUETA_DEL_MOMENTO[momento].toLowerCase()}`
    const listo = await guardar(clave, `No se pudo planear «${que.nombre}».`, () =>
      planear(
        [{ ...que, dia, momento, evento_id }],
        `Planeaste «${que.nombre}» (${donde}).`,
        `Deshecho: «${que.nombre}» ya no está en el plan.`
      )
    )
    if (listo) terminar()
  }

  return (
    <>
      <Hoja
        abierta={abierta}
        hayCambios={() => hayAlgoEscrito && !yaSeMando()}
        onCerrar={async () => {
          if (await sePuedeSalir()) terminar()
        }}
        origen={origen}
        titulo={`Planear · ${nombreDelDiaPlaneado(dia, hoy)}`}
      >
        <SelectorDeMomento
          momento={momento}
          onMomento={(m) => {
            setMomento(m)
            setError(null)
          }}
        />
        <QueComida
          momento={momento}
          guardando={guardando}
          error={error}
          onSinError={() => setError(null)}
          estimacion={estimacion}
          onEstimacion={setEstimacion}
          textoDePorciones={porciones}
          onTextoDePorciones={setPorciones}
          accion={{ quieta: 'Planear', ocupada: 'Planeando…' }}
          onHabitual={({ id, nombre }) => void agregar(id, { nombre, comida_id: id })}
          onReceta={({ id, nombre }, porciones) =>
            void agregar(id, { nombre, comida_id: id, porciones })
          }
          onSobra={({ id, nombre, comida_id }, porciones) =>
            void agregar(id, { nombre, comida_id, tanda_id: id, porciones })
          }
          onAOjo={(leida) => void agregar(A_OJO, leida)}
        />
        {evento_id === null ? (
          <Button
            variant="text"
            size="lg"
            multilinea
            className="mt-auto shrink-0 self-start px-4"
            onClick={async () => {
              if (!(await sePuedeSalir())) return
              setIrAlEvento(true)
              terminar()
            }}
          >
            <CalendarPlus aria-hidden="true" />
            Crear un evento este día
          </Button>
        ) : null}
      </Hoja>
      {dialogo}
    </>
  )
}
