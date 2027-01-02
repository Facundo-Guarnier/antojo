import { crearSesionCompartida, type SesionCompartida } from '@/lib/sesion-compartida'

/**
 * La sesión de Guarnold ID (`id.guarnold.com.ar`), si corresponde.
 *
 * Se prende por dominio: servida desde `*.guarnold.com.ar`, la app no tiene login propio, le pide a Guarnold ID un
 * pase de 10 minutos y con eso consulta Supabase. La URL va en el código porque no cambia por entorno.
 * `VITE_CUENTA_URL` es solo para probar en local contra un Guarnold ID local (vacía lo apaga).
 *
 * Es un módulo aparte de `auth.ts` porque también lo importa `supabase.ts`: juntos serían un ciclo.
 */
const URL_GUARNOLD_ID = 'https://id.guarnold.com.ar'
const enProduccion = window.location.hostname.endsWith('.guarnold.com.ar')
const urlCuenta =
  (import.meta.env.VITE_CUENTA_URL as string | undefined) ??
  (enProduccion ? URL_GUARNOLD_ID : undefined)

/** La URL de Guarnold ID sin barra final, o `null` en modo propio. */
export const urlDeCuenta = urlCuenta ? urlCuenta.replace(/(?<!\/)\/+$/, '') : null

const oyentes = new Set<() => void>()

/** Avisa cuando una renovación del pase trajo otra cuenta, o ninguna. Devuelve cómo dejar de escuchar. */
export function alCambiarLaCuenta(avisar: () => void): () => void {
  oyentes.add(avisar)
  return () => void oyentes.delete(avisar)
}

/**
 * El pase lo renueva quien lo necesite, casi siempre una consulta a la base. Si mientras tanto se entró con otra
 * cuenta en otra pestaña, esa renovación la trae sin que la app se entere y seguiría mostrando los datos de la
 * anterior. Por eso se compara el usuario en cada respuesta.
 *
 * El pase de otra cuenta no se entrega: el pedido que lo espera se armó con la de antes, y guardaría sus datos en la que
 * entró. Vale hasta que se recargue la página, aunque en el medio la sesión se haya cerrado.
 */
function avisandoCambios(base: SesionCompartida): SesionCompartida {
  let idAnterior: string | null = null
  let duena: string | null = null
  const obtenerSesion = async () => {
    const sesion = await base.obtenerSesion()
    const id = sesion?.usuario.id ?? null
    const cambio = idAnterior !== null && id !== idAnterior
    idAnterior = id
    duena ??= id
    if (cambio) oyentes.forEach((avisar) => avisar())
    return sesion
  }
  return {
    ...base,
    obtenerSesion,
    obtenerToken: async () => {
      const sesion = await obtenerSesion()
      if (sesion && sesion.usuario.id !== duena) throw new Error('La sesión cambió de cuenta.')
      return sesion?.accessToken ?? null
    },
  }
}

export const sesionCentral = urlDeCuenta
  ? avisandoCambios(crearSesionCompartida({ urlCuenta: urlDeCuenta }))
  : null
