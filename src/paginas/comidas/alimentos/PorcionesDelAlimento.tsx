import { Plus, X } from 'lucide-react'
import { useId, useRef } from 'react'
import { Campo } from '@/components/campo'
import { Button } from '@/components/ui/button'
import { cardVariants } from '@/components/ui/card'
import { IconButton } from '@/components/ui/icon-button'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import type { PorcionEnBorrador } from '@/paginas/comidas/alimentos/borradorDeAlimento'
import { cn } from '@/lib/utils'

interface Props {
  porciones: PorcionEnBorrador[]
  predeterminada: string | null
  errorDe: (campo: string) => string | undefined
  onTocar: (campo: string) => void
  onAgregar: () => void
  onCambiar: (id: string, cambios: Partial<Omit<PorcionEnBorrador, 'id'>>) => void
  onQuitar: (id: string) => void
  onPredeterminada: (id: string) => void
}

/** Las medidas caseras del alimento: «1 plato son 150 g». */
export function PorcionesDelAlimento({
  porciones,
  predeterminada,
  errorDe,
  onTocar,
  onAgregar,
  onCambiar,
  onQuitar,
  onPredeterminada,
}: Props) {
  const id = useId()
  const agregar = useRef<HTMLButtonElement>(null)
  const actual = porciones.some((p) => p.id === predeterminada)
    ? predeterminada
    : (porciones[0]?.id ?? null)

  return (
    <div className="flex flex-col gap-3">
      <RadioGroup
        aria-label="Porción que se usa al agregar el alimento"
        value={actual}
        onValueChange={onPredeterminada}
        className="flex flex-col gap-3"
      >
        {porciones.map((p, i) => (
          <div
            key={p.id}
            role="group"
            aria-label={`Porción ${i + 1}`}
            className={cn(cardVariants({ variant: 'filled' }), 'flex flex-col gap-1 p-3')}
          >
            <div className="grid grid-cols-[1fr_6rem_auto] items-start gap-2">
              <Campo
                etiqueta="Medida"
                placeholder="taza"
                autoComplete="off"
                maxLength={60}
                value={p.nombre}
                error={errorDe(`porciones.${i}.nombre`)}
                onChange={(e) => onCambiar(p.id, { nombre: e.target.value })}
                onBlur={() => onTocar(`porciones.${i}.nombre`)}
              />
              <Campo
                etiqueta="Gramos"
                inputMode="decimal"
                autoComplete="off"
                value={p.gramos}
                error={errorDe(`porciones.${i}.gramos`)}
                onChange={(e) => onCambiar(p.id, { gramos: e.target.value })}
                onBlur={() => onTocar(`porciones.${i}.gramos`)}
              />
              <IconButton
                className="mt-4.5"
                aria-label={`Quitar ${p.nombre.trim() || `la porción ${i + 1}`}`}
                onClick={() => {
                  // El botón con el foco desaparece.
                  agregar.current?.focus()
                  onQuitar(p.id)
                }}
              >
                <X aria-hidden="true" />
              </IconButton>
            </div>
            {porciones.length > 1 ? (
              <div className="flex min-h-10 items-center gap-3">
                <RadioGroupItem id={`${id}-${p.id}`} value={p.id} />
                <Label
                  htmlFor={`${id}-${p.id}`}
                  className="py-2 text-m3-body-md leading-normal text-on-surface"
                >
                  Usar esta al agregar
                </Label>
              </div>
            ) : null}
          </div>
        ))}
      </RadioGroup>
      <Button
        ref={agregar}
        type="button"
        variant="tonal"
        className="self-start"
        onClick={onAgregar}
      >
        <Plus aria-hidden="true" />
        Agregar porción
      </Button>
    </div>
  )
}
