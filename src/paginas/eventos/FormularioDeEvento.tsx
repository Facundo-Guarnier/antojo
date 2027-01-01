import { Lightbulb } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Campo } from '@/components/campo'
import { CardSeccion } from '@/components/card-seccion'
import { esDeMadrugada } from '@/components/eventos/describirEvento'
import { SugerenciasDelDia } from '@/components/eventos/SugerenciasDelDia'
import { toast } from '@/components/ui/sonner'
import { nuevoId } from '@/datos/escritura'
import {
  admiteEncuentro,
  tieneResultado,
  useGuardarEvento,
  yaPaso,
  type Evento,
} from '@/datos/eventos'
import { diaDeHoy, sumarDias, zonaDelDispositivo } from '@/lib/dia'
import { sugerenciasDelTipo } from '@/lib/sugerencias'
import { mensajeAlGuardar } from '@/paginas/comidas/formulario/fallos'
import { PieDeFormulario } from '@/paginas/comidas/formulario/PieDeFormulario'
import { useAvisoDeCambios } from '@/paginas/comidas/formulario/useAvisoDeCambios'
import { useErroresVisibles } from '@/paginas/comidas/formulario/useErroresVisibles'
import {
  leerBorrador,
  leerDiaDelEvento,
  ULTIMO_DIA,
  type BorradorDeEvento,
} from '@/paginas/eventos/borradorDeEvento'
import { CampoDeCriterios } from '@/paginas/eventos/CampoDeCriterios'
import { CampoDeTipo } from '@/paginas/eventos/CampoDeTipo'
import { fechaLarga, PRIMER_DIA } from '@/paginas/hoy/diaDeLaVista'
import { useAhora } from '@/paginas/hoy/useAhora'

const HORA_INCOMPLETA = 'Completá la hora o dejala vacía.'

function ayudaDeLaHora(dia: string, hora: string): string {
  const elDia = leerDiaDelEvento(dia)
  if (!elDia || !hora || !esDeMadrugada(hora)) {
    return 'Antes de las 4:00 cuenta como parte de la noche del día anterior.'
  }
  const hoy = diaDeHoy()
  return `Es la madrugada del ${fechaLarga(sumarDias(elDia, 1), hoy)}, que cierra el ${fechaLarga(elDia, hoy)}.`
}

interface Props {
  /** El que se edita. Sin él, es nuevo. */
  evento?: Evento
  /** El día que se propone. */
  dia: string
  /** A dónde lleva «Cancelar». */
  salirA: string
}

export function FormularioDeEvento({ evento, dia, salirA }: Props) {
  const navegar = useNavigate()
  const guardar = useGuardarEvento()
  // Uno por formulario abierto: si se pierde la respuesta y se corrige algo, guarda el mismo evento y no otro.
  const [id] = useState(() => evento?.id ?? nuevoId())
  const [inicial] = useState<BorradorDeEvento>(() => ({
    tipo: evento?.tipo ?? null,
    dia: evento?.dia ?? dia,
    hora: evento?.hora ?? '',
    nombre: evento?.nombre ?? '',
    criterios: evento?.criterios ?? [],
    criterio: '',
  }))
  const [borrador, setBorrador] = useState(inicial)
  const cambiar = (cambios: Partial<BorradorDeEvento>) => setBorrador((b) => ({ ...b, ...cambios }))
  const { dialogo, dejarSalir } = useAvisoDeCambios(
    JSON.stringify(borrador) !== JSON.stringify(inicial)
  )

  const campoDeHora = useRef<HTMLInputElement>(null)
  // A medio escribir el navegador la entrega vacía: sin esto se guardaría sin hora y sin avisar.
  const [horaIncompleta, setHoraIncompleta] = useState(false)
  const mirarLaHora = () => {
    const incompleta = campoDeHora.current?.validity.badInput ?? false
    setHoraIncompleta(incompleta)
    return incompleta
  }

  const { errores, valor } = leerBorrador(borrador)
  const { formulario, errorDe, tocar, mostrarTodos } = useErroresVisibles(errores)
  const { tipo } = borrador
  const ahora = useAhora()
  const zona = zonaDelDispositivo()
  const elDia = leerDiaDelEvento(borrador.dia)
  // A otra fecha que ya pasó es una corrección: lo contestado sigue valiendo.
  const preguntarDeNuevo =
    evento !== undefined &&
    elDia !== null &&
    elDia !== evento.dia &&
    !yaPaso(
      { dia: elDia, hora: borrador.hora || null },
      { hoy: diaDeHoy(zona, ahora), ahora, zona }
    )
  const sugerencias = tipo ? sugerenciasDelTipo(tipo) : []

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (guardar.isPending) return
    if (mirarLaHora() || !valor) {
      mostrarTodos()
      return
    }
    guardar.mutate(
      { id, yaExiste: evento !== undefined, preguntarDeNuevo, ...valor },
      {
        onSuccess: () => {
          dejarSalir()
          // Sin nombrarlo: el aviso puede verse de pasada.
          toast('Guardaste el evento.')
          void navegar(`/eventos/${id}`, { replace: true })
        },
      }
    )
  }

  return (
    <>
      <form ref={formulario} noValidate onSubmit={enviar} className="flex flex-col gap-6">
        <CampoDeTipo valor={tipo} error={errorDe('tipo')} onValor={(t) => cambiar({ tipo: t })} />
        {evento &&
        evento.encuentro !== null &&
        tipo &&
        !admiteEncuentro(tipo) &&
        !preguntarDeNuevo ? (
          <p role="status" className="text-m3-body-md text-on-surface-variant">
            Con este tipo no se pregunta por la calidad del encuentro: al guardar se borra lo que
            habías contestado ahí.
          </p>
        ) : null}

        <div className="grid grid-cols-1 items-start gap-4 min-[600px]:grid-cols-2">
          <Campo
            etiqueta="Día"
            size="lg"
            type="date"
            min={PRIMER_DIA}
            max={ULTIMO_DIA}
            value={borrador.dia}
            error={errorDe('dia')}
            apoyo={
              evento && borrador.dia !== inicial.dia
                ? 'Lo que ya planeaste para el evento queda en el día que estaba.'
                : undefined
            }
            onChange={(e) => cambiar({ dia: e.target.value })}
            onBlur={() => tocar('dia')}
          />
          <Campo
            ref={campoDeHora}
            etiqueta="Hora (opcional)"
            size="lg"
            type="time"
            value={borrador.hora}
            error={horaIncompleta ? HORA_INCOMPLETA : undefined}
            apoyo={ayudaDeLaHora(borrador.dia, borrador.hora)}
            onChange={(e) => {
              setHoraIncompleta(false)
              cambiar({ hora: e.target.value })
            }}
            onBlur={mirarLaHora}
          />
        </div>
        {preguntarDeNuevo && tieneResultado(evento) ? (
          <p role="status" className="text-m3-body-md text-on-surface-variant">
            Para esa fecha todavía falta: al guardar se borra lo que habías contestado en «¿Cómo
            salió?».
          </p>
        ) : null}
        <Campo
          etiqueta="Nombre (opcional)"
          apoyo="Solo se ve al abrir el evento."
          size="lg"
          autoComplete="off"
          value={borrador.nombre}
          error={errorDe('nombre')}
          onChange={(e) => cambiar({ nombre: e.target.value })}
          onBlur={() => tocar('nombre')}
        />

        <CampoDeCriterios
          criterios={borrador.criterios}
          escrito={borrador.criterio}
          error={errorDe('criterio')}
          onCambio={cambiar}
        />

        {sugerencias.length > 0 ? (
          <CardSeccion titulo="Para tener en cuenta" icono={<Lightbulb aria-hidden="true" />}>
            <SugerenciasDelDia sugerencias={sugerencias} conCuando />
          </CardSeccion>
        ) : null}

        <PieDeFormulario
          accion={evento ? 'Guardar cambios' : 'Guardar evento'}
          guardando={guardar.isPending}
          fallo={guardar.isError ? mensajeAlGuardar(guardar.error) : null}
          onCancelar={() => void navegar(salirA)}
        />
      </form>
      {dialogo}
    </>
  )
}
