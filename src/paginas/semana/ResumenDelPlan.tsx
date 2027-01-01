import { Skeleton } from '@/components/ui/skeleton'
import type { Objetivo } from '@/datos/objetivos'
import { totalesDelPlan, type Planeada } from '@/datos/plan'
import { compararConObjetivo, NUTRIENTES_CON_OBJETIVO } from '@/lib/nutricion'
import { escribirValor, PRESENTACION } from '@/paginas/comidas/nutrientes'

const SIN_OBJETIVO = {
  kcal: null,
  proteinas_g: null,
  carbohidratos_g: null,
  grasas_g: null,
  fibra_g: null,
}
const NUMERO = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })

interface Props {
  planeadas: readonly Planeada[]
  /** `undefined` mientras no se sabe. */
  objetivo: Objetivo | null | undefined
}

/** Lo planeado del día, en chico: las calorías siempre, y lo demás solo si tiene objetivo. */
export function ResumenDelPlan({ planeadas, objetivo }: Props) {
  // Con todo salteado el total sería un 0 que no dice nada.
  if (planeadas.every((p) => p.salteada && !p.registro)) return null
  if (objetivo === undefined) return <Skeleton aria-hidden="true" className="h-5 w-3/4" />

  const totales = totalesDelPlan(planeadas)
  const comparados = compararConObjetivo(totales, objetivo ?? SIN_OBJETIVO)
  return (
    <dl
      aria-label="Resumen de lo planeado"
      className="flex flex-wrap gap-x-4 gap-y-1 text-m3-body-sm text-on-surface-variant"
    >
      {NUTRIENTES_CON_OBJETIVO.filter((n) => n === 'kcal' || comparados[n]).map((n) => {
        const { valor, parcial } = totales[n]
        const comparado = comparados[n]
        return (
          <div key={n} className="flex flex-wrap gap-x-1">
            <dt>{PRESENTACION[n].etiqueta}:</dt>
            <dd>
              <span className="text-on-surface">{escribirValor(n, valor)}</span>
              {comparado ? ` de ${NUMERO.format(comparado.objetivo)}` : null}
              {valor !== null && parcial ? ', parcial' : null}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}
