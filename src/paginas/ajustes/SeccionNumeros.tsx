import { EyeOff } from 'lucide-react'
import { useId } from 'react'
import { CardSeccion } from '@/components/card-seccion'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useGuardarPreferencias, usePreferencias } from '@/datos/preferencias'
import { avisarFallo } from '@/paginas/comidas/formulario/fallos'

export function SeccionNumeros() {
  const id = useId()
  const { data, isError, fetchStatus, refetch } = usePreferencias()
  const guardar = useGuardarPreferencias()
  // Lo último que se tocó, sin esperar a la base. Si falló, vuelve a lo guardado.
  const ocultar =
    guardar.variables && !guardar.isError
      ? guardar.variables.ocultar_numeros
      : data?.ocultar_numeros
  const fallo = data === undefined && (isError || fetchStatus === 'paused')

  const cambiar = (ocultar_numeros: boolean) =>
    guardar.mutate(
      { ocultar_numeros },
      {
        onError: (error) =>
          avisarFallo(error, 'No se pudo guardar el cambio.', () => cambiar(ocultar_numeros)),
      }
    )

  return (
    <CardSeccion titulo="Números" icono={<EyeOff aria-hidden="true" />}>
      {fallo ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-m3-body-md">No pudimos traer esta preferencia.</p>
          <Button variant="tonal" onClick={() => void refetch()}>
            Reintentar
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <label htmlFor={id} className="block text-m3-body-lg">
              Ocultar calorías y nutrientes
            </label>
            <p id={`${id}-ayuda`} className="text-m3-body-md text-on-surface-variant">
              Los registros los siguen guardando: podés volver a verlos cuando quieras.
            </p>
          </div>
          {ocultar === undefined ? (
            <Skeleton className="h-8 w-13 shrink-0 rounded-full" />
          ) : (
            <Switch
              id={id}
              aria-describedby={`${id}-ayuda`}
              checked={ocultar}
              onCheckedChange={cambiar}
            />
          )}
        </div>
      )}
    </CardSeccion>
  )
}
