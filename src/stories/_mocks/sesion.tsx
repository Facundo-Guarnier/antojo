import type { ReactNode } from 'react'
import { ProveedorDeTextoEscrito } from '@/paginas/hoy/escribir/ProveedorDeTextoEscrito'
import { SesionContexto, type Sesion } from '@/lib/sesion'

const SESION: Sesion = {
  usuario: { id: 'u1', email: 'invitada@ejemplo.com' },
  cargando: false,
  error: null,
  reintentar: () => {},
  cerrar: async () => {},
}

/** La sesión de una cuenta inventada, sin red, con lo que en la app va adentro de `Puertas`. */
export function ConSesion({ children, ...cambios }: Partial<Sesion> & { children: ReactNode }) {
  return (
    <SesionContexto.Provider value={{ ...SESION, ...cambios }}>
      <ProveedorDeTextoEscrito>{children}</ProveedorDeTextoEscrito>
    </SesionContexto.Provider>
  )
}
