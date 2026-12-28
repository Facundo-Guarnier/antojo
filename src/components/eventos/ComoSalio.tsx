import { MessageCircleQuestion } from 'lucide-react'
import { useId, useRef } from 'react'
import { CardSeccion } from '@/components/card-seccion'
import { TACTIL } from '@/components/eventos/tactil'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  admiteEncuentro,
  tieneResultado,
  useGuardarResultado,
  type Evento,
  type ResultadoAGuardar,
} from '@/datos/eventos'
import { EscalaDeCinco } from '@/paginas/hoy/EscalaDeCinco'
import { EstadoDeGuardado } from '@/paginas/hoy/EstadoDeGuardado'
import { leer, unasNotas } from '@/paginas/hoy/formularios'
import { useElegido, useTextoGuardado } from '@/paginas/hoy/useGuardadoSolo'

const PREGUNTAS: {
  campo: 'salio' | 'energia' | 'digestion' | 'deseo' | 'encuentro'
  titulo: string
  extremos: [string, string]
}[] = [
  { campo: 'salio', titulo: 'En general', extremos: ['Muy mal', 'Muy bien'] },
  { campo: 'energia', titulo: 'Energía', extremos: ['Muy baja', 'Muy alta'] },
  { campo: 'digestion', titulo: 'Digestión', extremos: ['Muy pesada', 'Muy liviana'] },
  { campo: 'deseo', titulo: 'Deseo', extremos: ['Muy bajo', 'Muy alto'] },
  { campo: 'encuentro', titulo: 'Calidad del encuentro', extremos: ['Muy mala', 'Muy buena'] },
]

type Guardar = (cambios: Omit<ResultadoAGuardar, 'id'>) => Promise<void>

/** Lo que se contesta después de un evento. Va con `key` por evento, para guardar lo pendiente en el que se escribió. */
export function ComoSalio({ evento }: { evento: Evento }) {
  const { mutateAsync } = useGuardarResultado()
  const guardar: Guardar = (cambios) => mutateAsync({ ...cambios, id: evento.id })
  const titulo = useRef<HTMLHeadingElement>(null)
  const { valor: sinRespuesta, elegir } = useElegido(
    evento.sin_respuesta,
    (sin_respuesta) => guardar({ sin_respuesta }),
    // Sin nombrar qué: el aviso puede verse de pasada.
    'el cambio'
  )
  const contestado = tieneResultado(evento)
  /** El botón que se toca desaparece: el foco pasa al título. */
  const cambiar = (nuevo: boolean) => {
    titulo.current?.focus({ preventScroll: true })
    elegir(nuevo)
  }

  if (sinRespuesta && !contestado) {
    return (
      <CardSeccion
        titulo="¿Cómo salió?"
        tituloRef={titulo}
        icono={<MessageCircleQuestion aria-hidden="true" />}
        descripcion="Elegiste no contestar, así que no te lo volvemos a preguntar."
        acciones={
          <Button variant="tonal" className={TACTIL} onClick={() => cambiar(false)}>
            Contestar igual
          </Button>
        }
      />
    )
  }
  return (
    <CardSeccion
      titulo="¿Cómo salió?"
      tituloRef={titulo}
      icono={<MessageCircleQuestion aria-hidden="true" />}
      descripcion="Todo es opcional y se guarda solo. Tocá de nuevo un número para borrarlo."
      acciones={
        contestado ? undefined : (
          <Button variant="text" className={TACTIL} onClick={() => cambiar(true)}>
            Prefiero no contestar
          </Button>
        )
      }
    >
      {PREGUNTAS.filter((p) => p.campo !== 'encuentro' || admiteEncuentro(evento.tipo)).map(
        ({ campo, ...escala }) => (
          <EscalaDeCinco
            key={campo}
            {...escala}
            que="esa respuesta"
            guardado={evento[campo]}
            guardar={(valor) => guardar({ [campo]: valor })}
          />
        )
      )}
      <Comentario comentario={evento.comentario} guardar={guardar} />
    </CardSeccion>
  )
}

function Comentario({ comentario, guardar }: { comentario: string | null; guardar: Guardar }) {
  const id = useId()
  const { texto, escribir, guardarYa, error, estado } = useTextoGuardado({
    guardado: comentario ?? '',
    leer: (t) => leer(unasNotas, t),
    guardar: (nuevo) => guardar({ comentario: nuevo }),
    que: 'el comentario',
  })
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <Label htmlFor={id}>Comentario</Label>
        <EstadoDeGuardado estado={estado} />
      </div>
      <Textarea
        id={id}
        value={texto}
        aria-invalid={error !== null}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => escribir(e.target.value)}
        onBlur={guardarYa}
      />
      {error ? (
        <p id={`${id}-error`} className="text-m3-body-sm text-error">
          {error}
        </p>
      ) : null}
      {estado === 'fallo' ? (
        <p className="flex flex-wrap items-center gap-x-2 text-m3-body-sm text-on-surface-variant">
          No se pudo guardar. Lo que escribiste sigue acá.
          <Button type="button" variant="text" className={TACTIL} onClick={guardarYa}>
            Reintentar
          </Button>
        </p>
      ) : null}
    </div>
  )
}
