import { Check } from 'lucide-react'
import { useId } from 'react'
import { Campo } from '@/components/campo'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { NOMBRE_DEL_TAMANO } from '@/paginas/hoy/describirRegistro'
import type { Estimacion } from '@/paginas/hoy/estimacion'
import { leer, unasKcal, unNombre } from '@/paginas/hoy/formularios'

const TAMANOS = ['chica', 'normal', 'grande'] as const

interface Props {
  valor: Estimacion
  onCambio: (valor: Estimacion) => void
  /** Recién al intentar guardar: antes, un campo vacío no es un error. */
  mostrarErrores: boolean
  ocultarNumeros: boolean
}

/** Como `CamposDeEstimacion` de Hoy, para algo que todavía no se comió. */
export function CamposAOjo({ valor, onCambio, mostrarErrores, ocultarNumeros }: Props) {
  const id = useId()
  const errorDe = (leido: { error?: string }) => (mostrarErrores ? leido.error : undefined)
  return (
    <>
      <Campo
        etiqueta="Qué comida"
        apoyo="Por ejemplo, pizza en lo de un amigo."
        autoComplete="off"
        value={valor.nombre}
        error={errorDe(leer(unNombre, valor.nombre))}
        onChange={(e) => onCambio({ ...valor, nombre: e.target.value })}
      />
      <div className="grid gap-1.5">
        <p id={id} className="text-m3-label-lg">
          Tamaño (opcional)
        </p>
        <ToggleGroup
          type="single"
          variant="segmented"
          size="lg"
          className="w-full"
          aria-labelledby={id}
          value={valor.tamano ?? ''}
          onValueChange={(t) =>
            onCambio({ ...valor, tamano: TAMANOS.find((tamano) => tamano === t) ?? null })
          }
        >
          {TAMANOS.map((t) => (
            <ToggleGroupItem key={t} value={t} className="min-w-0 flex-1 gap-1 px-2">
              {t === valor.tamano ? <Check aria-hidden="true" /> : null}
              {NOMBRE_DEL_TAMANO[t]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      {ocultarNumeros ? null : (
        <Campo
          etiqueta="Calorías (opcional)"
          apoyo="Si no las sabés, dejalo vacío: queda como «sin dato»."
          inputMode="decimal"
          autoComplete="off"
          value={valor.kcal}
          error={errorDe(leer(unasKcal, valor.kcal))}
          onChange={(e) => onCambio({ ...valor, kcal: e.target.value })}
        />
      )}
    </>
  )
}
