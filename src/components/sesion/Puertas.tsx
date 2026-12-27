import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { MisDatosEnDiferido } from '@/components/sesion/MisDatosEnDiferido'
import { PantallaConsentimiento } from '@/components/sesion/PantallaConsentimiento'
import { PantallaCargando, PantallaDeErrorDeSesion } from '@/components/sesion/PantallasDeEspera'
import { SinAcceso } from '@/components/sesion/SinAcceso'
import { useAcceso } from '@/lib/acceso'
import { irAEntrar, modoCentral } from '@/lib/auth'
import type { FuenteDeConsentimiento } from '@/lib/consentimiento'
import { useSesion } from '@/lib/sesion'

function IrAGuarnoldId() {
  useEffect(() => irAEntrar(), [])
  return <PantallaCargando />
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
 */
export function Puertas({ consentimiento, children }: Props) {
  const { usuario, cargando, error, reintentar } = useSesion()
  const acceso = useAcceso(usuario?.id)

  if (cargando) return <PantallaCargando />
  if (error) {
    return (
      <PantallaDeErrorDeSesion
        error={error}
        mensaje="No se pudo verificar tu sesión"
        onReintentar={reintentar}
      />
    )
  }
  if (!usuario) return modoCentral ? <IrAGuarnoldId /> : <Navigate to="/entrar" replace />

  if (acceso.isPending) return <PantallaCargando />
  if (acceso.isLoadingError) {
    return (
      <PantallaDeErrorDeSesion
        error={acceso.error}
        mensaje="No se pudo verificar tu acceso"
        onReintentar={() => void acceso.refetch()}
      />
    )
  }
  if (!acceso.data) return <SinAcceso email={usuario.email} />

  return (
    <PuertaDeConsentimiento usuarioId={usuario.id} fuente={consentimiento}>
      {children}
    </PuertaDeConsentimiento>
  )
}

function PuertaDeConsentimiento({
  usuarioId,
  fuente,
  children,
}: {
  usuarioId: string
  fuente: FuenteDeConsentimiento
  children: ReactNode
}) {
  const consultas = useQueryClient()
  const queryKey = ['consentimiento', usuarioId]
  const dado = useQuery({ queryKey, queryFn: fuente.leer, staleTime: Infinity })
  const aceptar = useMutation({
    mutationFn: fuente.aceptar,
    onSuccess: () => consultas.setQueryData(queryKey, true),
  })

  if (dado.isPending) return <PantallaCargando />
  if (dado.isLoadingError) {
    return (
      <PantallaDeErrorDeSesion
        error={dado.error}
        mensaje="No se pudo verificar tu consentimiento"
        onReintentar={() => void dado.refetch()}
      />
    )
  }
  if (!dado.data) {
    return (
      <PantallaConsentimiento
        onAceptar={() => aceptar.mutateAsync()}
        misDatos={<MisDatosEnDiferido />}
      />
    )
  }
  return children
}
