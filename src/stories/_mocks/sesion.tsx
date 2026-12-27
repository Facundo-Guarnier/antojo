import type { ReactNode } from 'react'
import { SesionContexto, type Sesion } from '@/lib/sesion'

const SESION: Sesion = {
  usuario: { id: 'u1', email: 'invitada@ejemplo.com' },
  cargando: false,
  error: null,
  reintentar: () => {},
  cerrar: async () => {},
}

/** La sesión de una cuenta inventada, sin red. */
export function ConSesion({ children, ...cambios }: Partial<Sesion> & { children: ReactNode }) {
  return (
    <SesionContexto.Provider value={{ ...SESION, ...cambios }}>{children}</SesionContexto.Provider>
  )
}
