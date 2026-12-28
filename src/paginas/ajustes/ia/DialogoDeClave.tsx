import { ExternalLink } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Campo } from '@/components/campo'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from '@/components/ui/sonner'
import { ErrorDeIA, useGuardarClaveIA, type DatosDelProveedor } from '@/datos/ia'
import { UNA_CLAVE } from '@/paginas/ajustes/ia/formularios'
import { PieDeFormulario } from '@/paginas/comidas/formulario/PieDeFormulario'
import { leer } from '@/paginas/hoy/formularios'

interface Props {
  proveedor: DatosDelProveedor
  reemplaza: boolean
  /** El botón que lo abrió: ahí vuelve el foco. */
  origen: HTMLElement
  onCerrado: () => void
}

/** Pide la clave y la manda. Solo vive en este campo: se vacía apenas se guarda. */
export function DialogoDeClave({ proveedor, reemplaza, origen, onCerrado }: Props) {
  const { nombre, id, dondeSeSacaLaClave, aviso } = proveedor
  const guardarClave = useGuardarClaveIA()
  const campo = useRef<HTMLInputElement>(null)
  const candado = useRef(false)
  const [clave, setClave] = useState('')
  const [mostrarError, setMostrarError] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [fallo, setFallo] = useState<string | null>(null)
  const leida = leer(UNA_CLAVE, clave)

  // Mientras guarda no se cierra: parecería que se canceló.
  const cerrar = () => {
    if (!candado.current) onCerrado()
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (candado.current) return
    setMostrarError(true)
    if (leida.valor === undefined) {
      campo.current?.focus()
      return
    }
    candado.current = true
    setGuardando(true)
    setFallo(null)
    try {
      await guardarClave({ proveedor: id, clave: leida.valor })
      setClave('')
      toast(`Guardaste la clave de ${nombre}.`)
      onCerrado()
    } catch (error) {
      setFallo(error instanceof ErrorDeIA ? error.message : 'No se pudo guardar. Probá de nuevo.')
    } finally {
      candado.current = false
      setGuardando(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(abrir) => {
        if (!abrir) cerrar()
      }}
    >
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={(evento) => {
          evento.preventDefault()
          origen.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {reemplaza ? `Reemplazar la clave de ${nombre}` : `Tu clave de ${nombre}`}
          </DialogTitle>
          <DialogDescription>
            Se guarda cifrada y no se vuelve a mostrar. Si podés, ponele un tope de gasto en{' '}
            {nombre}.{aviso && ` ${aviso}`}
          </DialogDescription>
        </DialogHeader>
        <a
          href={dondeSeSacaLaClave}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-12 items-center gap-2 justify-self-start rounded-sm text-m3-label-lg text-primary underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-hidden"
        >
          Sacar una clave en {nombre}
          <ExternalLink aria-hidden="true" className="size-4 shrink-0" />
          <span className="sr-only">(se abre en otra pestaña)</span>
        </a>
        <form noValidate onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4">
          <Campo
            ref={campo}
            etiqueta="Clave"
            clave
            size="lg"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={clave}
            readOnly={guardando}
            error={mostrarError ? leida.error : undefined}
            onChange={(e) => setClave(e.target.value)}
          />
          <PieDeFormulario
            grande
            accion="Guardar clave"
            guardando={guardando}
            fallo={fallo}
            onCancelar={cerrar}
          />
        </form>
      </DialogContent>
    </Dialog>
  )
}
