import { useEffect, useRef, useState } from 'react'
import { toast } from '@/components/ui/sonner'
import type { Leido } from '@/paginas/hoy/formularios'
import { mensajeDeFallo } from '@/paginas/hoy/mensajeDeFallo'

export type Guardado = 'guardando' | 'guardado' | 'fallo' | null

/**
 * Lo que se elige con un toque y se guarda en el momento. Se ve elegido enseguida; si no se pudo guardar vuelve a lo que
 * estaba y lo avisa, con la opción de reintentar.
 */
export function useElegido<T>(
  guardado: T,
  guardar: (valor: T) => Promise<void>,
  /** Para el aviso: «No se pudo guardar tu energía». Sin el valor. */
  que: string
): { valor: T; elegir: (valor: T) => void; estado: Guardado } {
  const [elegido, setElegido] = useState<{ valor: T } | null>(null)
  const [estado, setEstado] = useState<Guardado>(null)
  const turno = useRef(0)

  function elegir(valor: T) {
    const este = ++turno.current
    setElegido({ valor })
    setEstado('guardando')
    guardar(valor).then(
      () => {
        if (este === turno.current) setEstado('guardado')
      },
      (error: unknown) => {
        // Si se tocó otra cosa después, vale lo último.
        if (este !== turno.current) return
        setElegido(null)
        setEstado('fallo')
        toast.error(`No se pudo guardar ${que}. ${mensajeDeFallo(error)}`, {
          action: { label: 'Reintentar', onClick: () => elegir(valor) },
        })
      }
    )
  }

  return { valor: elegido ? elegido.valor : guardado, elegir, estado }
}

const PAUSA_AL_ESCRIBIR = 1000

interface Texto<T> {
  /** Lo que hay en la base, como texto. Vale mientras no se escriba. */
  guardado: string
  leer: (texto: string) => Leido<T>
  guardar: (valor: T) => Promise<void>
  que: string
}

/**
 * Un campo de texto que se guarda solo: al dejar de escribir, al salir del campo y al irse de la pantalla. Si falla, lo
 * escrito queda y se puede reintentar.
 */
export function useTextoGuardado<T>({ guardado, leer, guardar, que }: Texto<T>) {
  const [escrito, setEscrito] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [estado, setEstado] = useState<Guardado>(null)
  /** Lo escrito que todavía no se mandó, o que no se pudo guardar. */
  const pendiente = useRef<string | null>(null)
  const turno = useRef(0)
  const reloj = useRef<ReturnType<typeof setTimeout>>(undefined)
  const enPantalla = useRef(true)

  function mandar({ mostrarError }: { mostrarError: boolean }) {
    clearTimeout(reloj.current)
    const texto = pendiente.current
    if (texto === null) return
    const leido = leer(texto)
    if (leido.error !== undefined) {
      if (mostrarError) setError(leido.error)
      return
    }
    const este = ++turno.current
    pendiente.current = null
    setEstado('guardando')
    guardar(leido.valor as T).then(
      () => {
        if (este === turno.current) setEstado('guardado')
      },
      (motivo: unknown) => {
        // Si ya se mandó algo más nuevo, eso es lo que vale.
        if (este !== turno.current) return
        pendiente.current ??= texto
        setEstado('fallo')
        if (!enPantalla.current) {
          toast.error(`No se pudo guardar ${que}. ${mensajeDeFallo(motivo)}`)
        }
      }
    )
  }

  const alIrse = useRef(() => {})
  useEffect(() => {
    alIrse.current = () => mandar({ mostrarError: false })
  })
  useEffect(() => {
    enPantalla.current = true
    const alOcultar = () => {
      if (document.visibilityState === 'hidden') alIrse.current()
    }
    // También lo mira `estaEscribiendo`, para no recargar por una versión nueva con algo que no se guardó.
    const alCerrar = (evento: Event) => {
      if (pendiente.current !== null) evento.preventDefault()
    }
    document.addEventListener('visibilitychange', alOcultar)
    window.addEventListener('beforeunload', alCerrar)
    return () => {
      document.removeEventListener('visibilitychange', alOcultar)
      window.removeEventListener('beforeunload', alCerrar)
      enPantalla.current = false
      alIrse.current()
    }
  }, [])

  function escribir(texto: string) {
    setEscrito(texto)
    setError(null)
    setEstado(null)
    pendiente.current = texto
    clearTimeout(reloj.current)
    reloj.current = setTimeout(() => alIrse.current(), PAUSA_AL_ESCRIBIR)
  }

  return {
    texto: escrito ?? guardado,
    escribir,
    /** Al salir del campo, y también para reintentar. */
    guardarYa: () => mandar({ mostrarError: true }),
    error,
    estado,
  }
}
