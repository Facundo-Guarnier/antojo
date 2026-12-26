import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useObjetivoVigente } from '@/datos/objetivos'
import { usePreferencias } from '@/datos/preferencias'
import { totalesDe, type Registro } from '@/datos/registros'
import { NUTRIENTES_CON_OBJETIVO, type NutrienteConObjetivo, type Total } from '@/lib/nutricion'
import { cn } from '@/lib/utils'
import { falloDeConsulta } from '@/paginas/hoy/falloDeConsulta'

const NOMBRE: Record<NutrienteConObjetivo, string> = {
  kcal: 'Calorías',
  proteinas_g: 'Proteínas',
  carbohidratos_g: 'Carbohidratos',
  grasas_g: 'Grasas',
  fibra_g: 'Fibra',
}

const ENTERO = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })

function escribir(valor: number, unidad: string): string {
  return valor > 0 && valor < 0.5 ? `menos de 1 ${unidad}` : `${ENTERO.format(valor)} ${unidad}`
}

function Dato({
  nutriente,
  total: { valor, parcial },
  objetivo,
}: {
  nutriente: NutrienteConObjetivo
  total: Total
  objetivo: number | null
}) {
  const unidad = nutriente === 'kcal' ? 'kcal' : 'g'
  return (
    <div className={cn('min-w-0', nutriente === 'kcal' && 'col-span-2 min-[600px]:col-span-1')}>
      <dt className="text-m3-body-sm text-on-surface-variant">{NOMBRE[nutriente]}</dt>
      <dd className="text-m3-body-sm text-on-surface-variant">
        <span className="text-m3-title-md text-on-surface">
          {valor === null ? 'Sin dato' : escribir(valor, unidad)}
        </span>
        {objetivo === null ? null : ` de ${ENTERO.format(objetivo)}`}
        {valor !== null && parcial ? ', parcial' : null}
      </dd>
    </div>
  )
}

function Aviso({ texto, onReintentar }: { texto: string; onReintentar: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2">
      <p role="status" className="text-m3-body-sm text-on-surface-variant">
        {texto}
      </p>
      <Button variant="text" size="sm" onClick={onReintentar}>
        Reintentar
      </Button>
    </div>
  )
}

/** Calorías y macros del día, en chico. Con los números ocultos no dibuja nada, tampoco para un lector de pantalla. */
export function ResumenDelDia({ dia, registros }: { dia: string; registros: Registro[] }) {
  const preferencias = usePreferencias()
  const objetivo = useObjetivoVigente(dia)

  if (preferencias.data?.ocultar_numeros) return null
  if (falloDeConsulta(preferencias)) {
    return (
      <Aviso
        texto="No pudimos leer tus preferencias, así que los números quedan ocultos."
        onReintentar={() => void preferencias.refetch()}
      />
    )
  }
  const sinObjetivo = falloDeConsulta(objetivo) !== null
  // Hasta saber si están ocultos no se muestra ningún número.
  if (!preferencias.data || (objetivo.data === undefined && !sinObjetivo)) {
    return <Skeleton aria-hidden="true" className="h-24 w-full rounded-lg" />
  }

  const totales = totalesDe(registros)
  const hayParciales = NUTRIENTES_CON_OBJETIVO.some((n) => totales[n].parcial)
  return (
    <Card variant="tonal" className="flex flex-col gap-2 p-4">
      <h2 className="sr-only">Resumen del día</h2>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 min-[600px]:grid-cols-5">
        {NUTRIENTES_CON_OBJETIVO.map((n) => (
          <Dato key={n} nutriente={n} total={totales[n]} objetivo={objetivo.data?.[n] ?? null} />
        ))}
      </dl>
      {hayParciales ? (
        <p className="text-m3-body-sm text-on-surface-variant">
          A algo de lo que anotaste le falta algún dato: lo real es eso o más.
        </p>
      ) : null}
      {sinObjetivo ? (
        <Aviso texto="No pudimos traer tu objetivo." onReintentar={() => void objetivo.refetch()} />
      ) : null}
    </Card>
  )
}
