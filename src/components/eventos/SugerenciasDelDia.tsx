import { ExternalLink } from 'lucide-react'
import { Plegable } from '@/components/eventos/Plegable'
import type { Sugerencia } from '@/lib/sugerencias'

const CUANDO: Record<Sugerencia['cuando'], string> = {
  'mismo-dia': 'Para ese día',
  'dia-anterior': 'Para el día anterior',
}

interface Props {
  sugerencias: readonly Sugerencia[]
  /** Dice para qué día es cada una. Hace falta al verlas desde el evento: los textos hablan de «hoy» y «mañana». */
  conCuando?: boolean
}

/** Lo que la app puede sugerir, cada cosa con sus fuentes plegadas. Los textos delatan el tipo de evento. */
export function SugerenciasDelDia({ sugerencias, conCuando = false }: Props) {
  if (sugerencias.length === 0) return null
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-4">
        {sugerencias.map(({ id, texto, cuando, fuentes }) => (
          <li key={id} className="flex flex-col gap-1">
            {conCuando ? (
              <p className="text-m3-label-md text-on-surface-variant">{CUANDO[cuando]}</p>
            ) : null}
            <p className="text-m3-body-md text-on-surface">{texto}</p>
            <div className="-mx-2">
              <Plegable titulo={fuentes.length === 1 ? 'Ver la fuente' : 'Ver las fuentes'}>
                <ul className="flex flex-col">
                  {fuentes.map(({ titulo, url }) => (
                    <li key={url}>
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-12 items-center gap-2 rounded-xs text-m3-body-md text-primary underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-hidden"
                      >
                        <span className="min-w-0 wrap-break-word">{titulo}</span>
                        <ExternalLink aria-hidden="true" className="size-4 shrink-0" />
                        <span className="sr-only">(se abre en otra pestaña)</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </Plegable>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-m3-body-sm text-on-surface-variant">
        Es información general, no un consejo médico.
      </p>
    </div>
  )
}
