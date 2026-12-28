import { useRef, useState } from 'react'
import { toast } from '@/components/ui/sonner'
import { mensajeDeFallo } from '@/paginas/hoy/mensajeDeFallo'

/** Lo que guarda una hoja que se cierra sola: un segundo toque no guarda dos veces, y un error la deja abierta. */
export function useGuardadoDeHoja() {
  const candado = useRef(false)
  const cerrada = useRef(false)
  /** La clave de lo que se está guardando. */
  const [guardando, setGuardando] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  /** Devuelve si se guardó. */
  async function guardar(
    clave: string,
    siFalla: string,
    escribir: () => Promise<unknown>
  ): Promise<boolean> {
    if (candado.current) return false
    candado.current = true
    setError(null)
    setGuardando(clave)
    try {
      await escribir()
      return true
    } catch (motivo) {
      candado.current = false
      const mensaje = `${siFalla} ${mensajeDeFallo(motivo)}`
      setError(mensaje)
      // Se cerró sin esperar: en la hoja ya no lo ve nadie.
      if (cerrada.current) toast.error(mensaje)
      return false
    } finally {
      setGuardando(null)
    }
  }

  return {
    guardando,
    error,
    setError,
    guardar,
    /** Si hay un guardado en curso o ya hecho: cerrar no pierde nada. */
    yaSeMando: () => candado.current,
    alCerrar: () => {
      cerrada.current = true
    },
  }
}
