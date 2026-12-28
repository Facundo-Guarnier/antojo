import { useEffect, useEffectEvent, type ComponentProps } from 'react'
import type { Evento } from '@/datos/eventos'
import { objetivoVigente, type Objetivo } from '@/datos/objetivos'
import type { Planeada } from '@/datos/plan'
import { diasDeLaSemana } from '@/lib/semana'
import { idDelDia } from '@/paginas/semana/semanaDeLaVista'
import { TarjetaDelDia } from '@/paginas/semana/TarjetaDelDia'

/** Apilados en el teléfono; con más ancho, las columnas que entren sin apretar los nombres. */
export const GRILLA = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-3'

type Props = Omit<
  ComponentProps<typeof TarjetaDelDia>,
  'dia' | 'planeadas' | 'eventos' | 'objetivo'
> & {
  lunes: string
  planeadas: Planeada[]
  eventos: Evento[]
  /** `undefined` mientras no se sabe. */
  objetivos: Objetivo[] | undefined
}

/** Los siete días. Se monta con el lunes de `key`: en el teléfono, al abrir la semana actual, hoy queda a la vista. */
export function DiasDeLaSemana({ lunes, planeadas, eventos, objetivos, ...comun }: Props) {
  const dias = diasDeLaSemana(lunes)

  const mostrarHoy = useEffectEvent(() => {
    // El lunes ya se ve. Si la página está corrida, es que se volvió con «atrás» a donde estaba.
    if (dias.indexOf(comun.hoy) < 1 || window.scrollY > 0) return
    if (!window.matchMedia('(max-width: 599px)').matches) return
    document.getElementById(idDelDia(comun.hoy))?.scrollIntoView({ block: 'start' })
  })
  useEffect(() => mostrarHoy(), [])

  return (
    <div className={GRILLA}>
      {dias.map((dia) => (
        <TarjetaDelDia
          key={dia}
          dia={dia}
          planeadas={planeadas.filter((p) => p.dia === dia)}
          eventos={eventos.filter((e) => e.dia === dia)}
          objetivo={objetivos && objetivoVigente(objetivos, dia)}
          {...comun}
        />
      ))}
    </div>
  )
}
