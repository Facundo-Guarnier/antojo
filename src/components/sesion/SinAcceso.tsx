import { LogOut } from 'lucide-react'
import { EntradaAntojo } from '@/components/sesion/EntradaAntojo'
import { useSalir } from '@/components/sesion/useSalir'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'

/**
 * La cuenta existe, pero no tiene Antojo habilitado. No es un error ni se arregla reintentando: la pantalla dice con
 * qué cuenta se entró (lo típico es haber entrado con otra) y ofrece salir.
 */
export function SinAcceso({ email }: { email: string | null }) {
  const { salir, saliendo, error } = useSalir()

  return (
    <EntradaAntojo
      titulo="Sin acceso"
      descripcion={
        <div className="flex flex-col gap-2">
          {email ? (
            <p>
              Entraste como{' '}
              <strong className="font-medium [overflow-wrap:anywhere] text-on-surface">
                {email}
              </strong>
              .
            </p>
          ) : null}
          <p>
            Antojo se usa por invitación y todavía no está habilitado para esta cuenta. Si querías
            entrar con otra, salí y probá de nuevo.
          </p>
          <p>
            Si antes la usabas, lo que cargaste sigue guardado. Para llevártelo o borrarlo, pedíselo
            a quien te invitó.
          </p>
        </div>
      }
      error={error}
      acciones={
        <Button onClick={salir} disabled={saliendo}>
          {saliendo ? <Spinner /> : <LogOut aria-hidden="true" />}
          {saliendo ? 'Saliendo…' : 'Salir y entrar con otra cuenta'}
        </Button>
      }
    />
  )
}
