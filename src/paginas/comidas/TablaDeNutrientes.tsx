import { escribirValor, PRESENTACION } from '@/paginas/comidas/nutrientes'
import { NUTRIENTES, type Nutriente } from '@/lib/nutricion'

interface Props {
  valores: Record<Nutriente, { valor: number | null; parcial: boolean }>
}

/** Los ocho nutrientes, uno por renglón. */
export function TablaDeNutrientes({ valores }: Props) {
  return (
    <dl className="grid grid-cols-1 gap-x-8 min-[600px]:grid-cols-2">
      {NUTRIENTES.map((n) => {
        const { valor, parcial } = valores[n]
        return (
          <div
            key={n}
            className="flex min-h-10 items-center justify-between gap-4 border-b border-outline-variant py-2 text-m3-body-md last:border-b-0 min-[600px]:nth-last-2:border-b-0"
          >
            <dt className="text-on-surface-variant">{PRESENTACION[n].etiqueta}</dt>
            <dd className={valor === null ? 'text-on-surface-variant' : undefined}>
              {escribirValor(n, valor)}
              {parcial && valor !== null ? (
                <span className="text-on-surface-variant"> · parcial</span>
              ) : null}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}
