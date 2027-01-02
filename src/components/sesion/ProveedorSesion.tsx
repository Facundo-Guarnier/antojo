import { useQueryClient } from '@tanstack/react-query'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react'
import { flushSync } from 'react-dom'
import type { PropsDeCambiosSinSubir } from '@/components/sesion/CambiosSinSubir'
import {
  alCerrarEnOtraPestana,
  avisarCierre,
  borrarCopias,
  cambiosSinSubir,
  marcarSesion,
  sesionCerradaDesdeQueSeAbrio,
} from '@/lib/almacen-local'
import { escucharSesion, irAEntrar, salir, usuarioActual, type Usuario } from '@/lib/auth'
import { SesionContexto, type Sesion } from '@/lib/sesion'

type AvisoDeCambios = ComponentType<PropsDeCambiosSinSubir>
type Estado = Pick<Sesion, 'usuario' | 'cargando' | 'error'>

const CARGANDO: Estado = { usuario: null, cargando: true, error: null }

/**
 * La sesión de toda la app. Va una sola vez, en la raíz, y no se desmonta.
 *
 * - Los permisos de la base se aplican al pedir los datos: no saben nada de los que ya están en la caché. Por eso, si
 *   la cuenta cambia o se cierra, la caché se vacía (`clear`; invalidarla dejaría los datos en memoria).
 * - Con otra cuenta además se recarga la página: también hay datos en los formularios abiertos. Se desmontan antes, para
 *   que ninguno pregunte si salir.
 * - Si se cerró la sesión en otra pestaña también se recarga: el pase que quedó en memoria todavía sirve, y la lista se
 *   volvería a guardar en el dispositivo.
 * - Si ya había un usuario confirmado, un fallo al volver a preguntar no lo saca de la app.
 * - La copia de la lista de compras se borra al cerrar sesión o al entrar con otra cuenta. Si la sesión solo venció, queda sin
 *   mostrarse hasta que vuelva a entrar la misma: puede tener cambios sin subir.
 */
export function ProveedorSesion({ children }: { children: ReactNode }) {
  const consultas = useQueryClient()
  const [estado, setEstado] = useState<Estado>(CARGANDO)
  const [intento, setIntento] = useState(0)
  /** La primera cuenta de esta página. Queda aunque se cierre la sesión: `sesion-central` no da el pase de otra. */
  const duena = useRef<string | null>(null)
  const [aviso, setAviso] = useState<(PropsDeCambiosSinSubir & { Aviso: AvisoDeCambios }) | null>(
    null
  )

  useEffect(() => {
    let vivo = true
    let confirmado: Usuario | null = null
    const recargar = () => {
      flushSync(() => setEstado(CARGANDO))
      window.location.reload()
    }
    const recargarSiSeCerro = () => {
      if (!sesionCerradaDesdeQueSeAbrio()) return false
      recargar()
      return true
    }
    const preguntar = () => {
      if (recargarSiSeCerro()) return
      usuarioActual()
        .then((usuario) => {
          if (!vivo || recargarSiSeCerro()) return
          const anterior = confirmado
          confirmado = usuario
          if (anterior && anterior.id !== usuario?.id) consultas.clear()
          marcarSesion(usuario === null)
          if (usuario) {
            borrarCopias({ salvo: usuario.id })
            duena.current ??= usuario.id
            if (duena.current !== usuario.id) {
              recargar()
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
    const dejarDeEscucharElCierre = alCerrarEnOtraPestana(recargarSiSeCerro)
    return () => {
      vivo = false
      dejarDeEscuchar()
      dejarDeEscucharElCierre()
    }
  }, [consultas, intento])

  const reintentar = useCallback(() => {
    setEstado(CARGANDO)
    setIntento((n) => n + 1)
  }, [])

  const cerrar = useCallback<Sesion['cerrar']>(
    async (opciones) => {
      const cuenta = duena.current
      if (cuenta && cambiosSinSubir(cuenta) > 0) {
        // Aparte del arranque: casi nunca hace falta.
        const { CambiosSinSubir: Aviso } = await import('@/components/sesion/CambiosSinSubir')
        const seguir = await new Promise<boolean>((onDecidir) =>
          setAviso({ Aviso, cuenta, onDecidir })
        )
        setAviso(null)
        if (!seguir) return
      }
      await salir(opciones)
      consultas.clear()
      avisarCierre()
      borrarCopias()
      // Al inicio y no a la página donde se cerró: puede entrar otra cuenta.
      irAEntrar(`${window.location.origin}/`)
    },
    [consultas]
  )

  const sesion = useMemo(() => ({ ...estado, reintentar, cerrar }), [estado, reintentar, cerrar])
  return (
    <SesionContexto.Provider value={sesion}>
      {children}
      {aviso ? <aviso.Aviso cuenta={aviso.cuenta} onDecidir={aviso.onDecidir} /> : null}
    </SesionContexto.Provider>
  )
}
