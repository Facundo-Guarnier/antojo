import { Plus } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Campo } from '@/components/campo'
import { IconButton } from '@/components/ui/icon-button'

interface Props {
  onAgregar: (nombre: string, cantidad: string | null) => void
}

/** Siempre a la vista. Enter agrega y deja listo para escribir lo siguiente. */
export function AgregarAMano({ onAgregar }: Props) {
  const campo = useRef<HTMLInputElement>(null)
  const [nombre, setNombre] = useState('')
  const [cantidad, setCantidad] = useState('')
  const [agregado, setAgregado] = useState('')

  function agregar(evento: FormEvent) {
    evento.preventDefault()
    const limpio = nombre.trim()
    campo.current?.focus()
    if (!limpio) return
    onAgregar(limpio, cantidad.trim() || null)
    setNombre('')
    setCantidad('')
    setAgregado(`Agregaste ${limpio}.`)
  }

  return (
    <form
      onSubmit={agregar}
      aria-label="Agregar a la lista"
      // Lo mira el aviso de versión nueva, para no recargar encima.
      data-sin-guardar={nombre || cantidad ? 'true' : undefined}
      className="sticky top-0 z-10 -mx-3 flex items-center gap-2 bg-surface px-3 pt-2 pb-3 min-[600px]:mx-0 min-[600px]:px-0"
    >
      <Campo
        ref={campo}
        flotante
        etiqueta="Qué falta"
        containerClassName="min-w-0 flex-1"
        value={nombre}
        maxLength={120}
        autoComplete="off"
        enterKeyHint="done"
        onChange={(e) => setNombre(e.target.value)}
      />
      <Campo
        flotante
        etiqueta="Cantidad"
        containerClassName="w-27 shrink-0"
        value={cantidad}
        maxLength={60}
        autoComplete="off"
        enterKeyHint="done"
        onChange={(e) => setCantidad(e.target.value)}
      />
      <IconButton type="submit" variant="filled" className="size-12" aria-label="Agregar">
        <Plus aria-hidden="true" />
      </IconButton>
      <p role="status" className="sr-only">
        {agregado}
      </p>
    </form>
  )
}
