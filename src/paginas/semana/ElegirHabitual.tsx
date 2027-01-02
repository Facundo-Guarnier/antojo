import { Check, Plus, Utensils } from 'lucide-react'
import { useCallback, useState } from 'react'
import { EsqueletoLista } from '@/components/esqueleto-lista'
import { EstadoVacio } from '@/components/estado-vacio'
import { Button } from '@/components/ui/button'
import { cardVariants } from '@/components/ui/card'
import { Spinner } from '@/components/ui/circular-progress'
import { ListItem } from '@/components/ui/list-item'
import { esReceta, useComidas, type Comida } from '@/datos/comidas'
import type { Momento } from '@/datos/registros'
import { cn } from '@/lib/utils'
import { Consulta } from '@/paginas/hoy/Consulta'
import { describirComida } from '@/paginas/hoy/describirRegistro'

interface Props {
  momento: Momento
  /** El id de la que se está guardando. */
  guardando: string | null
  /** La que está planeada ahora, si se está cambiando. */
  actual?: string | null
  onHabitual: (comida: Comida) => void
  onAOjo: () => void
}

/** Las comidas habituales, primero las del momento: con un toque queda planeada. */
export function ElegirHabitual({ momento, guardando, actual, onHabitual, onAOjo }: Props) {
  const comidas = useComidas()
  /** «Ver las de otros momentos» desaparece al tocarlo: el foco sigue en la primera que se sumó. */
  const [primeraDeOtras, setPrimeraDeOtras] = useState<string>()
  const recibirElFoco = useCallback((opcion: HTMLElement | null) => opcion?.focus(), [])

  return (
    <Consulta
      consulta={comidas}
      siFalla="No pudimos traer tus comidas habituales"
      cargando={<EsqueletoLista filas={3} />}
    >
      {(guardadas) => {
        const todas = guardadas.filter((c) => !esReceta(c))
        if (todas.length === 0) {
          return (
            <EstadoVacio
              className="py-8"
              icono={Utensils}
              titulo="Todavía no tenés comidas habituales"
              ayuda="Podés escribirla a ojo. Las habituales se crean en Comidas."
              accion={
                <Button variant="tonal" size="lg" onClick={onAOjo}>
                  Escribirla a ojo
                </Button>
              }
            />
          )
        }
        const otras = todas.filter((c) => c.momento !== null && c.momento !== momento)
        const visibles = [
          ...todas.filter((c) => c.momento === momento),
          ...todas.filter((c) => c.momento === null),
          ...(primeraDeOtras === undefined ? [] : otras),
        ]
        return (
          <div className="flex flex-col gap-2">
            {visibles.length === 0 ? null : (
              <ul
                aria-label="Habituales"
                className={cn(
                  cardVariants({ variant: 'tonal' }),
                  'divide-y divide-outline-variant overflow-hidden'
                )}
              >
                {visibles.map((comida) => (
                  <li key={comida.id}>
                    <ListItem
                      ref={comida.id === primeraDeOtras ? recibirElFoco : undefined}
                      className="focus-visible:ring-inset"
                      headline={
                        <span className="block wrap-break-word whitespace-normal">
                          {comida.nombre}
                          {comida.id === actual ? (
                            <span className="sr-only">, la actual</span>
                          ) : null}
                        </span>
                      }
                      supporting={describirComida(comida)}
                      aria-disabled={guardando !== null}
                      aria-busy={guardando === comida.id}
                      trailing={
                        guardando === comida.id ? (
                          <Spinner />
                        ) : comida.id === actual ? (
                          <Check className="size-5" aria-hidden="true" />
                        ) : (
                          <Plus className="size-5" aria-hidden="true" />
                        )
                      }
                      onClick={() => onHabitual(comida)}
                    />
                  </li>
                ))}
              </ul>
            )}
            {primeraDeOtras === undefined && otras.length > 0 ? (
              <Button
                variant="text"
                size="lg"
                multilinea
                className="self-start px-4"
                onClick={() => setPrimeraDeOtras(otras[0].id)}
              >
                Ver las habituales de otros momentos ({otras.length})
              </Button>
            ) : null}
          </div>
        )
      }}
    </Consulta>
  )
}
