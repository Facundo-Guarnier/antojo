import { useId } from 'react'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import type { Planeada } from '@/datos/plan'
import { MARGEN } from '@/datos/tandas'
import { escribirPorciones } from '@/paginas/cocina/porciones'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'
import { conMayuscula } from '@/paginas/hoy/diaDeLaVista'
import { nombreDelDiaPlaneado } from '@/paginas/semana/semanaDeLaVista'

interface Props {
  planeadas: Planeada[]
  hoy: string
  elegidas: ReadonlySet<string>
  /** Cuántas salieron. `null` si lo escrito no sirve. */
  salieron: number | null
  onElegir: (id: string, elegida: boolean) => void
}

/** Lo ya planeado del mismo plato, para que salga de lo que se cocinó. */
export function PlaneadasDeLaTanda({ planeadas, hoy, elegidas, salieron, onElegir }: Props) {
  const id = useId()
  if (planeadas.length === 0) return null
  const van = planeadas.filter((p) => elegidas.has(p.id)).reduce((n, p) => n + p.porciones, 0)
  return (
    <div role="group" aria-labelledby={`${id}-titulo`} className="grid gap-1">
      <p id={`${id}-titulo`} className="text-m3-label-lg">
        Ya lo tenías planeado: ¿cuáles salen de acá?
      </p>
      <ul>
        {planeadas.map((p) => (
          <li key={p.id} className="flex min-h-12 items-center gap-4">
            <Label
              htmlFor={`${id}-${p.id}`}
              className="min-w-0 flex-1 py-3 text-m3-body-lg leading-normal wrap-break-word"
            >
              {conMayuscula(nombreDelDiaPlaneado(p.dia, hoy))},{' '}
              {ETIQUETA_DEL_MOMENTO[p.momento].toLowerCase()} · {escribirPorciones(p.porciones)}
            </Label>
            <Switch
              id={`${id}-${p.id}`}
              checked={elegidas.has(p.id)}
              onCheckedChange={(elegida) => onElegir(p.id, elegida)}
            />
          </li>
        ))}
      </ul>
      <p role="status" className="text-m3-body-sm text-on-surface-variant">
        {salieron !== null && van > salieron + MARGEN
          ? `Marcaste ${escribirPorciones(van)} y salieron ${escribirPorciones(salieron)}: para alguna no va a alcanzar.`
          : null}
      </p>
    </div>
  )
}
