import { useState } from 'react'
import { Campo } from '@/components/campo'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import { useGuardarComida, type ComidaAGuardar } from '@/datos/comidas'
import { avisar } from '@/paginas/hoy/avisos'
import { leer, unNombre } from '@/paginas/hoy/formularios'
import { mensajeDeFallo } from '@/paginas/hoy/mensajeDeFallo'

export type Oferta = Pick<ComidaAGuardar, 'nombre' | 'momento' | 'ingredientes'>

interface Props {
  oferta: Oferta
  onGuardada: () => void
  onAhoraNo: () => void
}

/** Después de registrar varios alimentos: guardarlos juntos para la próxima. */
export function OfrecerHabitual({ oferta, onGuardada, onAhoraNo }: Props) {
  const [nombre, setNombre] = useState(oferta.nombre)
  const [mostrarErrores, setMostrarErrores] = useState(false)
  const { mutate, isPending, isSuccess, error } = useGuardarComida()
  const leido = leer(unNombre, nombre)

  return (
    <form
      noValidate
      className="flex flex-1 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        setMostrarErrores(true)
        if (leido.error !== undefined || isPending || isSuccess) return
        mutate(
          { ...oferta, nombre: leido.valor, favorita: false },
          {
            onSuccess: () => {
              avisar(`«${leido.valor}» quedó entre tus habituales.`)
              onGuardada()
            },
          }
        )
      }}
    >
      <p role="status" className="text-m3-body-md text-on-surface-variant">
        Ya quedó registrado. Si la comés seguido, guardala como habitual y la próxima la anotás con
        un toque.
      </p>
      <Campo
        etiqueta="Nombre"
        autoComplete="off"
        value={nombre}
        error={mostrarErrores ? leido.error : undefined}
        onChange={(e) => setNombre(e.target.value)}
      />
      {error ? (
        <Alert>
          <AlertDescription>
            No se pudo guardar como habitual, pero lo que comiste sigue registrado.{' '}
            {mensajeDeFallo(error)}
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="mt-auto flex flex-wrap justify-end gap-2">
        <Button type="button" variant="text" onClick={onAhoraNo}>
          Ahora no
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? <Spinner /> : null}
          Guardar como habitual
        </Button>
      </div>
    </form>
  )
}
