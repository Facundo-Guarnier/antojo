import { useEffect, useRef, type ReactNode } from 'react'
import { ID_DE_LA_ZONA } from '@/paginas/hoy/volverElFoco'

const AL_CERRARSE_EL_DIALOGO = 400

interface Props {
  /** Lo que se muestra: al cambiar puede haberse ido lo que tenía el foco. */
  plan: unknown
  children: ReactNode
}

/**
 * Como `ZonaDeComidas` de Hoy: si se borra o se mueve la que tenía el foco, queda acá. Lleva el mismo `id` porque es el que
 * busca `Hoja` cuando el botón que la abrió ya no está.
 */
export function ZonaDeLaSemana({ plan, children }: Props) {
  const zona = useRef<HTMLDivElement>(null)
  const ultimo = useRef<Element | null>(null)
  useEffect(() => {
    if (!ultimo.current || ultimo.current.isConnected) return
    ultimo.current = null
    const rescatar = () => {
      if (document.activeElement === document.body) zona.current?.focus({ preventScroll: true })
    }
    rescatar()
    // Si una hoja o una confirmación todavía se está cerrando, el foco se pierde recién cuando termina.
    const reloj = setTimeout(rescatar, AL_CERRARSE_EL_DIALOGO)
    return () => clearTimeout(reloj)
  }, [plan])

  return (
    <div
      ref={zona}
      id={ID_DE_LA_ZONA}
      role="group"
      aria-label="Los días de la semana"
      tabIndex={-1}
      className="min-w-0 focus-visible:outline-hidden"
      onFocus={(e) => {
        // Los avisos y las hojas son portales: su foco no es de acá.
        if (e.currentTarget.contains(e.target)) ultimo.current = e.target
      }}
    >
      {children}
    </div>
  )
}
