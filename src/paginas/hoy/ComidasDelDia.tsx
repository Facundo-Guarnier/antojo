import { cardVariants } from '@/components/ui/card'
import { MOMENTOS, type Registro } from '@/datos/registros'
import { cn } from '@/lib/utils'
import { RegistroDelDia, type AccionesDeRegistro } from '@/paginas/hoy/RegistroDelDia'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'

interface Props extends AccionesDeRegistro {
  registros: Registro[]
  ocultarNumeros: boolean
}

/** Lo comido, agrupado por momento. Los momentos sin nada no se nombran: no es una lista de lo que falta. */
export function ComidasDelDia({ registros, ...acciones }: Props) {
  return (
    <div className="flex flex-col gap-4">
      {MOMENTOS.map((momento) => {
        const deEse = registros.filter((r) => r.momento === momento)
        if (deEse.length === 0) return null
        return (
          <section key={momento} aria-labelledby={`momento-${momento}`}>
            <h2 id={`momento-${momento}`} className="mb-2 px-1 text-m3-title-md">
              {ETIQUETA_DEL_MOMENTO[momento]}
            </h2>
            <ul
              className={cn(
                cardVariants({ variant: 'tonal' }),
                'divide-y divide-outline-variant overflow-hidden'
              )}
            >
              {deEse.map((registro) => (
                <RegistroDelDia key={registro.id} registro={registro} {...acciones} />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
