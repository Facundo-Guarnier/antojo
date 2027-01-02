import { Check } from 'lucide-react'
import { useId, type Ref } from 'react'
import { Campo } from '@/components/campo'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

const OPCIONES = [
  { valor: '0,5', texto: '½', nombre: 'Media receta' },
  { valor: '1', texto: '1', nombre: 'Una receta' },
  { valor: '2', texto: '2', nombre: 'Dos recetas' },
  { valor: 'otra', texto: 'Otra', nombre: 'Otra cantidad' },
] as const
export type OpcionDeVeces = (typeof OPCIONES)[number]['valor']

interface Props {
  opcion: OpcionDeVeces
  onOpcion: (opcion: OpcionDeVeces) => void
  /** Lo escrito a mano, si es otra. */
  texto: string
  error?: string
  /** El campo de «Otra». */
  campo?: Ref<HTMLInputElement>
  onTexto: (texto: string) => void
}

/** Cuántas veces la receta: lo común con un toque, o a mano. */
export function CuantasVeces({ opcion, onOpcion, texto, error, campo, onTexto }: Props) {
  const id = useId()
  return (
    <div className="grid gap-1.5">
      <p id={id} className="text-m3-label-lg">
        Cuántas veces la receta
      </p>
      <ToggleGroup
        type="single"
        variant="segmented"
        size="lg"
        className="w-full"
        aria-labelledby={id}
        value={opcion}
        // Tocar la elegida no la saca: siempre hay una.
        onValueChange={(v) => {
          const elegida = OPCIONES.find((o) => o.valor === v)
          if (elegida) onOpcion(elegida.valor)
        }}
      >
        {OPCIONES.map((o) => (
          <ToggleGroupItem
            key={o.valor}
            value={o.valor}
            aria-label={o.nombre}
            className="min-w-0 flex-1 gap-1 px-2"
          >
            {o.valor === opcion ? <Check aria-hidden="true" /> : null}
            {o.texto}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {opcion === 'otra' ? (
        <Campo
          ref={campo}
          etiqueta="Cuántas"
          apoyo="Por ejemplo, 1,5."
          className="h-12"
          inputMode="decimal"
          autoComplete="off"
          value={texto}
          error={error}
          onChange={(e) => onTexto(e.target.value)}
        />
      ) : null}
    </div>
  )
}
