import { useState, type FormEvent } from 'react'
import { Campo } from '@/components/campo'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useBorrarMisDatos } from '@/datos/mis-datos'
import { BotonExportar } from '@/paginas/ajustes/BotonExportar'

const PALABRA = 'BORRAR'

interface Props {
  abierto: boolean
  onCerrar: () => void
}

/** Pide escribir la palabra: un toque de más no puede llevarse todo. Al terminar, `Puertas` muestra el consentimiento. */
export function DialogoBorrarTodo({ abierto, onCerrar }: Props) {
  const borrar = useBorrarMisDatos()
  const cerrar = () => {
    // Mientras borra no se cierra: parecería que se canceló.
    if (borrar.isPending) return
    borrar.reset()
    onCerrar()
  }
  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => {
        if (!abrir) cerrar()
      }}
    >
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>¿Borrar todos tus datos?</DialogTitle>
          <DialogDescription>
            Se eliminan lo que registraste, lo que planeaste, tus eventos con lo que contestaste,
            tus comidas y recetas, lo que cocinaste, tu lista de compras, tus alimentos, tus días,
            tus objetivos, tus claves y modelos de IA y tus preferencias. No se puede deshacer. Tu
            cuenta de Guarnold ID sigue igual, y al terminar vas a ver la pantalla del principio.
          </DialogDescription>
        </DialogHeader>
        <Confirmacion borrar={borrar} onCancelar={cerrar} />
      </DialogContent>
    </Dialog>
  )
}

/** Aparte para que lo escrito se vacíe al cerrar. */
function Confirmacion({
  borrar,
  onCancelar,
}: {
  borrar: ReturnType<typeof useBorrarMisDatos>
  onCancelar: () => void
}) {
  const [escrito, setEscrito] = useState('')
  const coincide = escrito.trim().toUpperCase() === PALABRA

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (coincide && !borrar.isPending) borrar.mutate()
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <div className="flex flex-col items-start gap-3 rounded-md bg-surface-container-highest p-4">
        <p className="text-m3-body-md">
          Antes te conviene exportarlos: es la única forma de conservar una copia.
        </p>
        <BotonExportar disabled={borrar.isPending} />
      </div>
      <Campo
        etiqueta={`Escribí ${PALABRA} para confirmar`}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        value={escrito}
        disabled={borrar.isPending}
        onChange={(e) => setEscrito(e.target.value)}
      />
      {borrar.isError ? (
        <Alert variant="destructive">
          <AlertDescription>
            No pudimos confirmar que se hayan borrado. Revisá tu conexión y probá de nuevo:
            repetirlo no trae problemas.
          </AlertDescription>
        </Alert>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="text" onClick={onCancelar} disabled={borrar.isPending}>
          Cancelar
        </Button>
        <Button type="submit" variant="destructive" disabled={!coincide || borrar.isPending}>
          {borrar.isPending ? <Spinner /> : null}
          {borrar.isPending ? 'Borrando…' : 'Borrar todo'}
        </Button>
      </DialogFooter>
    </form>
  )
}
