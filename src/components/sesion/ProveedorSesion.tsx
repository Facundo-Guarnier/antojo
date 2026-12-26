import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { escucharSesion, irAEntrar, salir, usuarioActual, type Usuario } from '@/lib/auth'
import { SesionContexto, type Sesion } from '@/lib/sesion'

type Estado = Pick<Sesion, 'usuario' | 'cargando' | 'error'>

const CARGANDO: Estado = { usuario: null, cargando: true, error: null }

/**
 * La sesión de toda la app. Va una sola vez, en la raíz, y no se desmonta.
 *
 * - Los permisos de la base se aplican al pedir los datos: no saben nada de los que ya están en la caché. Por eso, si
 *   la cuenta cambia o se cierra, la caché se vacía (`clear`; invalidarla dejaría los datos en memoria).
 * - Con otra cuenta además se recarga la página: también hay datos en los formularios abiertos.
 * - Si ya había un usuario confirmado, un fallo al volver a preguntar no lo saca de la app.
 */
export function ProveedorSesion({ children }: { children: ReactNode }) {
  const consultas = useQueryClient()
  const [estado, setEstado] = useState<Estado>(CARGANDO)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vivo = true
    let confirmado: Usuario | null = null
    const preguntar = () => {
      usuarioActual()
        .then((usuario) => {
          if (!vivo) return
          const anterior = confirmado
          confirmado = usuario
          if (anterior && anterior.id !== usuario?.id) {
            consultas.clear()
            if (usuario) {
              window.location.reload()
              return
            }
          }
          setEstado({ usuario, cargando: false, error: null })
        })
        .catch((error: unknown) => {
          if (!vivo || confirmado) return
          setEstado({ usuario: null, cargando: false, error })
        })
    }
    preguntar()
    const dejarDeEscuchar = escucharSesion(preguntar)
    return () => {
      vivo = false
      dejarDeEscuchar()
    }
  }, [consultas, intento])

  const reintentar = useCallback(() => {
    setEstado(CARGANDO)
    setIntento((n) => n + 1)
  }, [])

  const cerrar = useCallback<Sesion['cerrar']>(
    async (opciones) => {
      await salir(opciones)
      consultas.clear()
      // Al inicio y no a la página donde se cerró: puede entrar otra cuenta.
      irAEntrar(`${window.location.origin}/`)
    },
    [consultas]
  )

  const sesion = useMemo(() => ({ ...estado, reintentar, cerrar }), [estado, reintentar, cerrar])
  return <SesionContexto.Provider value={sesion}>{children}</SesionContexto.Provider>
}
