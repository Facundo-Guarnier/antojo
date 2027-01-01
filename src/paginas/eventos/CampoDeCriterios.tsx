import { Check, Plus } from 'lucide-react'
import { useId, useState } from 'react'
import { Campo } from '@/components/campo'
import { Plegable } from '@/components/eventos/Plegable'
import { TACTIL } from '@/components/eventos/tactil'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { Skeleton } from '@/components/ui/skeleton'
import { useCriteriosUsados } from '@/datos/eventos'
import { esElMismo, sumarCriterio } from '@/paginas/eventos/borradorDeEvento'
import { falloDeConsulta } from '@/paginas/hoy/falloDeConsulta'

/** Los más usados: más que esto es una lista para leer, no para elegir de un vistazo. */
const USADOS_A_MOSTRAR = 12

interface Props {
  criterios: string[]
  /** Lo que se está escribiendo. Es del formulario: al guardar también cuenta. */
  escrito: string
  error?: string
  onCambio: (cambios: { criterios?: string[]; criterio?: string }) => void
}

function Opciones({
  etiqueta,
  opciones,
  criterios,
  onTocar,
}: {
  etiqueta: string
  opciones: string[]
  criterios: string[]
  onTocar: (criterio: string) => void
}) {
  return (
    <ul aria-label={etiqueta} className="flex flex-wrap gap-2">
      {opciones.map((opcion) => {
        const elegido = criterios.some((c) => esElMismo(c, opcion))
        return (
          <li key={opcion} className="max-w-full">
            <Chip
              variant="filter"
              selected={elegido}
              className="h-auto max-w-full [&>button]:min-h-12 [&>button]:text-left"
              onClick={() => onTocar(opcion)}
            >
              {elegido ? <Check aria-hidden="true" /> : null}
              <span className="min-w-0 wrap-anywhere">{opcion}</span>
            </Chip>
          </li>
        )
      })}
    </ul>
  )
}

/** Criterios propios: se escriben o se eligen de los que ya se usaron. Tocar uno elegido lo saca. */
export function CampoDeCriterios({ criterios, escrito, error, onCambio }: Props) {
  const id = useId()
  const usados = useCriteriosUsados()
  // Uno que se saca queda a la vista, sin elegir: se puede volver a poner y el foco no se pierde.
  const [vistos, setVistos] = useState(criterios)
  const [problema, setProblema] = useState<string>()
  const [aviso, setAviso] = useState('')

  function agregar(texto: string): boolean {
    const suma = sumarCriterio(criterios, texto)
    setProblema(suma.error)
    if (!suma.criterios) return false
    const nuevos = suma.criterios.filter((c) => !vistos.some((v) => esElMismo(v, c)))
    if (nuevos.length > 0) setVistos([...vistos, ...nuevos])
    onCambio({ criterios: suma.criterios })
    return true
  }

  function agregarLoEscrito() {
    if (escrito.trim() === '' || !agregar(escrito)) return
    onCambio({ criterio: '' })
    setAviso(`Agregaste «${escrito.trim()}».`)
  }

  function tocar(criterio: string) {
    setAviso('')
    if (!criterios.some((c) => esElMismo(c, criterio))) {
      agregar(criterio)
      return
    }
    setProblema(undefined)
    onCambio({ criterios: criterios.filter((c) => !esElMismo(c, criterio)) })
  }

  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="text-m3-title-md">
        Criterios
      </h2>
      <p id={`${id}-ayuda`} className="text-m3-body-md text-on-surface-variant">
        Lo que querés tener en cuenta. Por ejemplo, «liviano», «sin ajo» o «2 horas antes».
      </p>
      <div className="flex items-start gap-2">
        <Campo
          etiqueta="Criterio (opcional)"
          aria-describedby={`${id}-ayuda`}
          containerClassName="min-w-0 flex-1"
          size="lg"
          autoComplete="off"
          enterKeyHint="done"
          value={escrito}
          error={problema ?? error}
          onChange={(e) => {
            setProblema(undefined)
            setAviso('')
            onCambio({ criterio: e.target.value })
          }}
          onKeyDown={(e) => {
            // Con algo escrito, Enter lo agrega en vez de guardar el evento.
            if (e.key !== 'Enter' || e.nativeEvent.isComposing || escrito.trim() === '') return
            e.preventDefault()
            agregarLoEscrito()
          }}
        />
        <Button
          type="button"
          variant="tonal"
          // A la altura del campo, que tiene la etiqueta arriba.
          className="mt-4.5 h-14 px-4"
          onClick={agregarLoEscrito}
        >
          <Plus aria-hidden="true" />
          Agregar
        </Button>
      </div>
      <p role="status" className="sr-only">
        {aviso}
      </p>
      {vistos.length > 0 ? (
        <Opciones
          etiqueta="Los de este evento"
          opciones={vistos}
          criterios={criterios}
          onTocar={tocar}
        />
      ) : null}
      {/* Plegados: pueden venir de otro tipo de evento. */}
      <Plegable titulo="Elegir de los que ya usaste">
        {usados.data !== undefined ? (
          usados.data.length === 0 ? (
            <p className="text-m3-body-md text-on-surface-variant">
              Todavía no usaste ninguno. Los que agregues van a aparecer acá.
            </p>
          ) : (
            <Opciones
              etiqueta="Los que ya usaste"
              opciones={usados.data.slice(0, USADOS_A_MOSTRAR)}
              criterios={criterios}
              onTocar={tocar}
            />
          )
        ) : falloDeConsulta(usados) ? (
          <div className="flex flex-wrap items-center gap-x-2">
            <p role="status" className="text-m3-body-md text-on-surface-variant">
              No pudimos traerlos. Podés escribirlos igual.
            </p>
            <Button
              type="button"
              variant="text"
              className={TACTIL}
              onClick={() => void usados.refetch()}
            >
              Reintentar
            </Button>
          </div>
        ) : (
          <div aria-busy="true">
            <p role="status" className="sr-only">
              Cargando…
            </p>
            <Skeleton aria-hidden="true" className="h-12 w-full" />
          </div>
        )}
      </Plegable>
    </div>
  )
}
