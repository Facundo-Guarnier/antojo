import { useEffect, useRef, type ReactNode } from 'react'
import { ID_DE_LA_ZONA } from '@/paginas/hoy/volverElFoco'

const AL_CERRARSE_EL_DIALOGO = 400

interface Props {
  /** Lo que se muestra: al cambiar puede haberse ido lo que tenía el foco. */
  registros: unknown
  children: ReactNode
}

/** Lo comido. Si se borra o se reemplaza el que tenía el foco, el foco queda acá y no vuelve al principio de la página. */
export function ZonaDeComidas({ registros, children }: Props) {
  const zona = useRef<HTMLDivElement>(null)
  const ultimo = useRef<Element | null>(null)
  useEffect(() => {
    if (!ultimo.current || ultimo.current.isConnected) return
    ultimo.current = null
    const rescatar = () => {
      if (document.activeElement === document.body) zona.current?.focus({ preventScroll: true })
    }
    rescatar()
    // Si la confirmación todavía se está cerrando, el foco se pierde recién cuando termina.
    const reloj = setTimeout(rescatar, AL_CERRARSE_EL_DIALOGO)
    return () => clearTimeout(reloj)
  }, [registros])

  return (
    <div
      ref={zona}
      id={ID_DE_LA_ZONA}
      role="group"
      aria-label="Lo que comiste"
      tabIndex={-1}
      className="min-w-0 focus-visible:outline-hidden"
      onFocus={(e) => {
        ultimo.current = e.target
      }}
    >
      {children}
    </div>
  )
}
