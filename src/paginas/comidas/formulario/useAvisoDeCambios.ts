import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import { useBlocker, type BlockerFunction } from 'react-router-dom'
import { useConfirmar, type OpcionesConfirmar } from '@/components/dialogo-confirmar'

export const DESCARTAR: OpcionesConfirmar = {
  titulo: '¿Descartar lo que escribiste?',
  descripcion: 'Todavía no se guardó.',
  accion: 'Descartar',
  cancelar: 'Seguir editando',
}

/**
 * Con cambios sin guardar, pregunta antes de ir a otra pantalla (también con «atrás») y antes de cerrar la pestaña. Va uno
 * solo por pantalla: el router admite un único bloqueo a la vez.
 */
export function useAvisoDeCambios(sucio: boolean): {
  dialogo: ReactNode
  /** Llamarlo justo antes de navegar después de guardar. */
  dejarSalir: () => void
} {
  const libre = useRef(false)
  const [dialogo, confirmar] = useConfirmar()
  const bloqueo = useBlocker(
    useCallback<BlockerFunction>(
      ({ currentLocation: desde, nextLocation: hacia }) =>
        sucio && !libre.current && desde.pathname + desde.search !== hacia.pathname + hacia.search,
      [sucio]
    )
  )

  useEffect(() => {
    if (bloqueo.state !== 'blocked') return
    void confirmar(DESCARTAR).then((descartar) => (descartar ? bloqueo.proceed() : bloqueo.reset()))
  }, [bloqueo, confirmar])

  useEffect(() => {
    if (!sucio) return
    const avisar = (evento: BeforeUnloadEvent) => {
      if (!libre.current) evento.preventDefault()
    }
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [sucio])

  const dejarSalir = useCallback(() => {
    libre.current = true
  }, [])
  return { dialogo, dejarSalir }
}
