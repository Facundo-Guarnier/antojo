import { EstadoError } from '@/components/estado-error'
import { EntradaAntojo } from '@/components/sesion/EntradaAntojo'
import { SelectorTema } from '@/components/selector-tema'
import { CircularProgress } from '@/components/ui/circular-progress'
import { causaDeError } from '@/lib/causa-de-error'
import type { VariableDeSupabase } from '@/lib/configuracion'

/** Todavía no se sabe si hay sesión o acceso: nada del shell se puede mostrar. */
export function PantallaCargando() {
  return (
    <main className="grid min-h-dvh place-items-center bg-surface">
      <div role="status" className="flex flex-col items-center gap-4">
        <CircularProgress indeterminate aria-hidden="true" />
        <p className="text-m3-body-lg text-on-surface-variant">Cargando…</p>
      </div>
    </main>
  )
}

interface ErrorProps {
  error: unknown
  mensaje: string
  /** Se sabe que no hay red, aunque no haya un error que lo diga. */
  sinRed?: boolean
  onReintentar: () => void
}

/** No se pudo averiguar si hay sesión, acceso o consentimiento. No es lo mismo que no tenerlos. */
export function PantallaDeErrorDeSesion({
  error,
  mensaje,
  sinRed = false,
  onReintentar,
}: ErrorProps) {
  const causa = sinRed ? 'sin-conexion' : causaDeError(error)
  return (
    <>
      <main className="grid min-h-dvh place-items-center bg-surface">
        <EstadoError
          causa={causa}
          mensaje={mensaje}
          // El texto de cada causa habla de «tus datos», y acá todavía no se pidió ninguno.
          detalle={
            causa === 'sin-conexion' ? undefined : 'Puede ser algo pasajero. Probá en un momento.'
          }
          error={error}
          onReintentar={onReintentar}
        />
      </main>
      <SelectorTema flotante />
    </>
  )
}

/** Faltan las variables de Supabase: pasa en un clon nuevo o en un deploy mal configurado. */
export function PantallaSinConfigurar({ faltantes }: { faltantes: VariableDeSupabase[] }) {
  return (
    <EntradaAntojo
      titulo="Falta configurar la app"
      descripcion="Antojo no puede conectarse a su base porque estas variables están vacías o no son válidas:"
    >
      <ul className="flex flex-col gap-2">
        {faltantes.map((nombre) => (
          <li
            key={nombre}
            className="rounded-md bg-surface-container-highest px-3 py-2 text-m3-body-md [overflow-wrap:anywhere]"
          >
            <code>{nombre}</code>
          </li>
        ))}
      </ul>
      <p className="text-m3-body-md text-on-surface-variant">
        En tu máquina van en <code>.env</code>; <code>.env.example</code> muestra el formato. En el
        sitio publicado, en las variables del hosting. Después hay que volver a compilar.
      </p>
    </EntradaAntojo>
  )
}
