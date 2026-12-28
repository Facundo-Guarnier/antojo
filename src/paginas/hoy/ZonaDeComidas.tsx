import { useRef, type ReactNode } from 'react'
import { useRescateDelFoco } from '@/paginas/hoy/useRescateDelFoco'
import { ID_DE_LA_ZONA } from '@/paginas/hoy/volverElFoco'

interface Props {
  /** Lo que se muestra: al cambiar puede haberse ido lo que tenía el foco. */
  registros: unknown
  children: ReactNode
}

/** Lo comido. Si se borra o se reemplaza el que tenía el foco, el foco queda acá y no vuelve al principio de la página. */
export function ZonaDeComidas({ registros, children }: Props) {
  const zona = useRef<HTMLDivElement>(null)
  const alEnfocar = useRescateDelFoco(registros, () => zona.current)

  return (
    <div
      ref={zona}
      id={ID_DE_LA_ZONA}
      role="group"
      aria-label="Lo que comiste"
      tabIndex={-1}
      className="min-w-0 focus-visible:outline-hidden"
      onFocus={alEnfocar}
    >
      {children}
    </div>
  )
}
