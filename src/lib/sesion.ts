import { createContext, useContext } from 'react'
import type { Usuario } from '@/lib/auth'

export interface Sesion {
  usuario: Usuario | null
  cargando: boolean
  /** No se pudo preguntar por la sesión. No es lo mismo que no tenerla: se muestra con reintentar. */
  error: unknown
  reintentar: () => void
  /** Cierra la sesión, vacía la caché y va a entrar. Si falla, tira y no navega: la sesión sigue abierta. */
  cerrar: (opciones?: { todas?: boolean }) => Promise<void>
}

export const SesionContexto = createContext<Sesion | null>(null)

export function useSesion(): Sesion {
  const sesion = useContext(SesionContexto)
  if (!sesion) throw new Error('useSesion necesita un <ProveedorSesion> más arriba.')
  return sesion
}
