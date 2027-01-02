import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { Campo } from '@/components/campo'
import { EntradaAntojo } from '@/components/sesion/EntradaAntojo'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import {
  entrarConClave,
  FaltaSegundoPasoError,
  loginPropioDisponible,
  modoCentral,
} from '@/lib/auth'
import { causaDeError } from '@/lib/causa-de-error'

/**
 * `/entrar`, solo para el modo propio (local). En modo central lleva al inicio y ahí deciden las puertas: mandar a
 * Guarnold ID desde acá volvería a `/entrar`, que mandaría de nuevo.
 */
export default function Entrar() {
  if (modoCentral) return <Navigate to="/" replace />
  return loginPropioDisponible ? <FormularioDeEntrada /> : <EntradaPorOtroSitio />
}

function EntradaPorOtroSitio() {
  return (
    <EntradaAntojo
      titulo="Acá no se puede entrar"
      descripcion="Esta dirección no tiene inicio de sesión. Usá la dirección habitual de Antojo, dentro de guarnold.com.ar."
    />
  )
}

function mensajeDeError(error: unknown): string {
  if (error instanceof FaltaSegundoPasoError) return error.message
  if (causaDeError(error) === 'sin-conexion') {
    return 'No se pudo conectar. Revisá tu conexión y probá de nuevo.'
  }
  // Solo un 400 habla de lo que se escribió: un 429 o un 5xx no dicen que esté mal.
  return (error as { status?: number }).status === 400
    ? 'El email o la contraseña no son correctos.'
    : 'No se pudo entrar. Probá de nuevo en un momento.'
}

/** Sin registro: el alta es por invitación, en Guarnold ID. */
function FormularioDeEntrada() {
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [entrando, setEntrando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const entrar = async (evento: FormEvent) => {
    evento.preventDefault()
    setError(null)
    setEntrando(true)
    try {
      await entrarConClave(email, clave)
      // Si la pestaña era de otra cuenta, `ProveedorSesion` la recarga a la vez y puede ganar: que recargue el inicio.
      window.history.replaceState(null, '', '/')
      window.location.assign('/')
    } catch (motivo) {
      setError(mensajeDeError(motivo))
      setEntrando(false)
    }
  }

  return (
    <form onSubmit={(evento) => void entrar(evento)}>
      <EntradaAntojo
        titulo="Entrar"
        descripcion="Con una cuenta de la base local."
        error={error}
        acciones={
          <Button type="submit" disabled={entrando}>
            {entrando ? <Spinner /> : null}
            {entrando ? 'Entrando…' : 'Entrar'}
          </Button>
        }
      >
        <Campo
          etiqueta="Email"
          type="email"
          autoComplete="username"
          size="lg"
          required
          value={email}
          onChange={(evento) => setEmail(evento.target.value)}
          disabled={entrando}
        />
        <Campo
          etiqueta="Contraseña"
          clave
          autoComplete="current-password"
          size="lg"
          required
          value={clave}
          onChange={(evento) => setClave(evento.target.value)}
          disabled={entrando}
        />
      </EntradaAntojo>
    </form>
  )
}
