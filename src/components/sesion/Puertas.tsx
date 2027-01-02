import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { MisDatosEnDiferido } from '@/components/sesion/MisDatosEnDiferido'
import { PantallaConsentimiento } from '@/components/sesion/PantallaConsentimiento'
import { PantallaCargando, PantallaDeErrorDeSesion } from '@/components/sesion/PantallasDeEspera'
import { SinAcceso } from '@/components/sesion/SinAcceso'
import { useAcceso } from '@/lib/acceso'
import { alBorrarCopias, borrarCopias, cuentaConCopia } from '@/lib/almacen-local'
import { irAEntrar, modoCentral } from '@/lib/auth'
import type { FuenteDeConsentimiento } from '@/lib/consentimiento'
import { esFalloDeRed } from '@/lib/fallo-de-red'
import { useSesion } from '@/lib/sesion'

const CADA_CUANTO_REINTENTA = 20_000

/** Al volver la red, o en un rato. */
function esperarParaReintentar(): Promise<void> {
  return new Promise((seguir) => {
    const listo = () => {
      clearTimeout(reloj)
      window.removeEventListener('online', listo)
      seguir()
    }
    const reloj = setTimeout(listo, CADA_CUANTO_REINTENTA)
    window.addEventListener('online', listo)
  })
}

/** En diferido, con la pantalla de Compras. Si no se pudo bajar, todo lo demás sigue y se vuelve a probar. */
const ListaAlDia = lazy(async () => {
  for (;;) {
    try {
      return await import('@/components/sesion/ListaAlDia')
    } catch {
      await esperarParaReintentar()
    }
  }
})
const ListaSinConexion = lazy(() =>
  import('@/paginas/compras/ListaSinConexion').catch(() => ({ default: NoSePudoBajar }))
)

function NoSePudoBajar() {
  return (
    <PantallaDeErrorDeSesion
      error={null}
      sinRed
      mensaje="No se pudo abrir tu lista sin conexión"
      onReintentar={() => window.location.reload()}
    />
  )
}

/** Con una señal muy mala, preguntar por la sesión puede tardar más de un minuto. */
const ESPERA_PARA_LA_LISTA = 5_000

function IrAGuarnoldId() {
  useEffect(() => irAEntrar(), [])
  return <PantallaCargando />
}

interface Pregunta {
  isPending: boolean
  isLoadingError: boolean
  fetchStatus: 'fetching' | 'paused' | 'idle'
  error: unknown
  refetch: () => unknown
}

/** Por qué no se sabe todavía la respuesta, o `null` si ya está. Sin red, react-query deja la pregunta en pausa. */
function sinRespuesta({ isPending, isLoadingError, fetchStatus, error }: Pregunta) {
  if (isLoadingError) return { esperando: false, sinRed: esFalloDeRed(error), error }
  if (!isPending) return null
  return { esperando: true, sinRed: fetchStatus === 'paused', error: null }
}

interface Props {
  consentimiento: FuenteDeConsentimiento
  children: ReactNode
}

/**
 * Tres preguntas, en orden: ¿hay sesión?, ¿esa cuenta tiene Antojo? y ¿dio su consentimiento?
 *
 * Si una falla se muestra el error con reintentar: no se manda a entrar a quien sigue con sesión ni se le dice «sin
 * acceso» a quien lo tiene. Si falla al volver a preguntar, vale la respuesta anterior, para no cerrar lo que se está
 * escribiendo. Son de la interfaz: a los datos los protegen los permisos de la base.
 *
 * Si falla porque no hay red y en el dispositivo está la lista de compras, se muestra la lista. Solo ahí: un «no» de verdad
 * no la muestra.
 */
export function Puertas({ consentimiento, children }: Props) {
  const consultas = useQueryClient()
  const { usuario, cargando, error, reintentar } = useSesion()
  const acceso = useAcceso(usuario?.id)
  const clave = ['consentimiento', usuario?.id]
  const dado = useQuery({
    queryKey: clave,
    queryFn: consentimiento.leer,
    staleTime: Infinity,
    enabled: Boolean(usuario) && acceso.data === true,
  })
  const aceptar = useMutation({
    mutationFn: consentimiento.aceptar,
    onSuccess: () => consultas.setQueryData(clave, true),
  })

  const falta = preguntaSinResponder()
  const volverAPreguntar = () => {
    if (falta && !falta.esperando) falta.reintentar()
  }
  const alVolverLaRed = useEffectEvent(volverAPreguntar)
  useEffect(() => {
    const alConectarse = () => alVolverLaRed()
    window.addEventListener('online', alConectarse)
    return () => window.removeEventListener('online', alConectarse)
  }, [])

  const adentro = !cargando && !error && acceso.data === true && dado.data === true
  // Retirar el consentimiento o borrar todo no dejan nada en el dispositivo.
  const sinConsentimiento = dado.data === false
  useEffect(() => {
    if (sinConsentimiento) borrarCopias()
  }, [sinConsentimiento])
  const preguntarDeNuevo = useEffectEvent(() => {
    if (adentro) void dado.refetch()
  })
  useEffect(
    () =>
      alBorrarCopias((deOtraPestana) => {
        if (deOtraPestana) preguntarDeNuevo()
      }),
    []
  )

  const lista = useListaSinConexion({
    cuenta: usuario?.id ?? null,
    esperando: falta?.esperando ?? false,
    sinRed: falta?.sinRed ?? false,
    sinResponder: falta !== null,
    adentro,
    onReintentar: volverAPreguntar,
  })

  function preguntaSinResponder() {
    if (cargando) return { esperando: true, sinRed: false, error: null, mensaje: '', reintentar }
    if (error) {
      const mensaje = 'No se pudo verificar tu sesión'
      return { esperando: false, sinRed: esFalloDeRed(error), error, mensaje, reintentar }
    }
    if (!usuario) return null
    const deAcceso = sinRespuesta(acceso)
    if (deAcceso) {
      const mensaje = 'No se pudo verificar tu acceso'
      return { ...deAcceso, mensaje, reintentar: () => void acceso.refetch() }
    }
    if (!acceso.data) return null
    const deConsentimiento = sinRespuesta(dado)
    if (!deConsentimiento) return null
    const mensaje = 'No se pudo verificar tu consentimiento'
    return { ...deConsentimiento, mensaje, reintentar: () => void dado.refetch() }
  }

  if (lista.cuenta) {
    return (
      <Suspense fallback={<PantallaCargando />}>
        <ListaSinConexion
          cuenta={lista.cuenta}
          onUsar={lista.onUsar}
          onSeguir={adentro ? lista.onSeguir : undefined}
        />
      </Suspense>
    )
  }
  if (falta) {
    if (falta.esperando && !falta.sinRed) return <PantallaCargando />
    return (
      <PantallaDeErrorDeSesion
        error={falta.error}
        sinRed={falta.sinRed}
        mensaje={falta.mensaje}
        onReintentar={falta.reintentar}
      />
    )
  }
  if (!usuario) return modoCentral ? <IrAGuarnoldId /> : <Navigate to="/entrar" replace />
  if (!acceso.data) return <SinAcceso email={usuario.email} />
  if (!dado.data) {
    return (
      <PantallaConsentimiento
        onAceptar={() => aceptar.mutateAsync()}
        misDatos={<MisDatosEnDiferido />}
      />
    )
  }
  return (
    <>
      {children}
      <Suspense fallback={null}>
        <ListaAlDia cuenta={usuario.id} />
      </Suspense>
    </>
  )
}

interface Situacion {
  cuenta: string | null
  esperando: boolean
  sinRed: boolean
  sinResponder: boolean
  adentro: boolean
  onReintentar: () => void
}

/**
 * Si corresponde mostrar la lista guardada en vez de la app. Una vez puesta queda mientras no haya respuesta, aunque se
 * vuelva a preguntar. Cuando la hay, entra sola a la app; si ya la estaban usando, no se la cambia debajo de los dedos: queda
 * hasta que toquen el botón.
 */
function useListaSinConexion(s: Situacion) {
  const [puesta, setPuesta] = useState<string | null>(null)
  const [enUso, setEnUso] = useState(false)
  const [tarda, setTarda] = useState(false)

  useEffect(() => {
    if (!s.esperando) return
    const reloj = setTimeout(() => setTarda(true), ESPERA_PARA_LA_LISTA)
    return () => {
      clearTimeout(reloj)
      setTarda(false)
    }
  }, [s.esperando])

  if (puesta === null && s.sinResponder && (s.sinRed || tarda)) {
    const guardada = cuentaConCopia()
    if (guardada !== null && (s.cuenta === null || s.cuenta === guardada)) setPuesta(guardada)
  }
  // Ya se sabe: o la respuesta es «no», o se puede entrar.
  if (puesta !== null && !s.sinResponder && !(s.adentro && enUso && s.cuenta === puesta)) {
    setPuesta(null)
    setEnUso(false)
  }

  const reintentar = useEffectEvent(s.onReintentar)
  useEffect(() => {
    if (puesta === null) return
    const reloj = setInterval(() => reintentar(), CADA_CUANTO_REINTENTA)
    return () => clearInterval(reloj)
  }, [puesta])

  return {
    cuenta: puesta,
    onUsar: () => setEnUso(true),
    onSeguir: () => {
      setPuesta(null)
      setEnUso(false)
    },
  }
}
