import { alCambiarLaCuenta, sesionCentral, urlDeCuenta } from '@/lib/sesion-central'
import { supabase } from '@/lib/supabase'

/**
 * La sesión, con una interfaz y dos modos:
 *
 * | Modo | Cuándo | Login |
 * |---|---|---|
 * | central | en `*.guarnold.com.ar`, o con `VITE_CUENTA_URL` en local | en Guarnold ID |
 * | propio | solo en local | `/entrar`, contra la base local |
 *
 * El resto de la app no sabe en qué modo está y nunca usa `supabase.auth` directo.
 */

export interface Usuario {
  id: string
  email: string | null
}

export const modoCentral = sesionCentral !== null

/**
 * El login propio no pide el segundo paso, así que fuera de local no se ofrece: en el dominio del hosting
 * (`*.netlify.app`) sería una entrada paralela a Guarnold ID.
 */
export const loginPropioDisponible =
  !modoCentral && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)

/** «Mi cuenta» de Guarnold ID: contraseña, segundo paso y sesiones son de la cuenta. `null` en modo propio. */
export const urlMiCuenta = urlDeCuenta ? `${urlDeCuenta}/mi-cuenta` : null

/** El usuario de la sesión, o `null` si no hay. Si no se pudo preguntar (red, 5xx), tira. */
export async function usuarioActual(): Promise<Usuario | null> {
  if (sesionCentral) {
    const sesion = await sesionCentral.obtenerSesion()
    return sesion ? { id: sesion.usuario.id, email: sesion.usuario.email } : null
  }
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  // `getUser` no tira: devuelve el error. Solo un 4xx dice «no hay sesión válida» (el 429 es un límite).
  const status = error?.status ?? 0
  if (error && (status < 400 || status >= 500 || status === 429)) throw error
  return user ? { id: user.id, email: user.email ?? null } : null
}

/**
 * Avisa cuando la sesión pudo cambiar. En modo central, al volver a la pestaña y cuando una renovación del pase
 * trae otra cuenta o ninguna: lo hecho en otra app se nota hasta 10 minutos después.
 */
export function escucharSesion(avisar: () => void): () => void {
  if (sesionCentral) {
    const alVolver = () => {
      if (document.visibilityState === 'visible') avisar()
    }
    document.addEventListener('visibilitychange', alVolver)
    const dejarDeEscuchar = alCambiarLaCuenta(avisar)
    return () => {
      document.removeEventListener('visibilitychange', alVolver)
      dejarDeEscuchar()
    }
  }
  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange(() => avisar())
  return () => subscription.unsubscribe()
}

/** Cierra la sesión; con `todas`, en todos los dispositivos y apps de la cuenta. Si falla, tira. */
export async function salir({ todas = false } = {}): Promise<void> {
  if (sesionCentral) return sesionCentral.salir({ todas })
  const { error } = await supabase.auth.signOut(todas ? { scope: 'global' } : undefined)
  if (error) throw error
}

/** Va a entrar: a Guarnold ID, que después vuelve a `volver`, o a `/entrar`. Siempre con una carga completa. */
export function irAEntrar(volver: string = window.location.href): void {
  if (sesionCentral) sesionCentral.irAEntrar(volver)
  else window.location.assign('/entrar')
}

/** La cuenta tiene verificación en dos pasos y el login propio no pide el código. */
export class FaltaSegundoPasoError extends Error {
  constructor() {
    super('Esta cuenta tiene verificación en dos pasos. Entrá con Guarnold ID.')
    this.name = 'FaltaSegundoPasoError'
  }
}

/** Solo modo propio. A una cuenta con dos pasos le cierra esa sesión a medias y le dice por qué. */
export async function entrarConClave(email: string, clave: string): Promise<void> {
  if (!loginPropioDisponible) throw new Error('El login es de id.guarnold.com.ar')
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: clave })
  if (error) throw error
  if (data.user.factors?.some((factor) => factor.status === 'verified')) {
    await supabase.auth.signOut({ scope: 'local' })
    throw new FaltaSegundoPasoError()
  }
}
