import { useState } from 'react'
import { useSesion } from '@/lib/sesion'

/** «Salir» en las pantallas anteriores al shell: el estado del botón y el aviso si no se pudo cerrar. */
export function useSalir() {
  const { cerrar } = useSesion()
  const [saliendo, setSaliendo] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const salir = async () => {
    setSaliendo(true)
    setError(null)
    try {
      await cerrar()
    } catch {
      setError('No se pudo cerrar la sesión: sigue abierta. Revisá tu conexión y probá de nuevo.')
    }
    // También si salió bien: se pudo cancelar para no perder los cambios de la lista.
    setSaliendo(false)
  }

  return { salir: () => void salir(), saliendo, error }
}
