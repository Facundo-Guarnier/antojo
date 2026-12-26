import { Plus, Utensils } from 'lucide-react'
import { useCallback, useState } from 'react'
import { EsqueletoLista } from '@/components/esqueleto-lista'
import { EstadoVacio } from '@/components/estado-vacio'
import { Button } from '@/components/ui/button'
import { cardVariants } from '@/components/ui/card'
import { Spinner } from '@/components/ui/circular-progress'
import { ListItem } from '@/components/ui/list-item'
import { normalizar } from '@/datos/alimentos'
import { useComidas, type Comida } from '@/datos/comidas'
import { useRecientes, type Momento, type Registro } from '@/datos/registros'
import { cn } from '@/lib/utils'
import { Consulta } from '@/paginas/hoy/Consulta'
import { describirComida, describirRegistro } from '@/paginas/hoy/describirRegistro'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'

interface Opcion {
  id: string
  nombre: string
  detalle: string
  elegir: () => void
}

function Opciones({
  titulo,
  opciones,
  guardando,
  enfocar,
}: {
  titulo: string
  opciones: Opcion[]
  guardando: string | null
  /** El id de la que recibe el foco al aparecer. */
  enfocar?: string
}) {
  const recibirElFoco = useCallback((opcion: HTMLElement | null) => opcion?.focus(), [])
  if (opciones.length === 0) return null
  return (
    <section aria-label={titulo}>
      <h3 className="mb-2 text-m3-title-sm">{titulo}</h3>
      <ul
        className={cn(
          cardVariants({ variant: 'tonal' }),
          'divide-y divide-outline-variant overflow-hidden'
        )}
      >
        {opciones.map(({ id, nombre, detalle, elegir }) => (
          <li key={id}>
            <ListItem
              ref={id === enfocar ? recibirElFoco : undefined}
              className="focus-visible:ring-inset"
              headline={<span className="block wrap-break-word whitespace-normal">{nombre}</span>}
              supporting={detalle}
              aria-disabled={guardando !== null}
              aria-busy={guardando === id}
              trailing={
                guardando === id ? <Spinner /> : <Plus className="size-5" aria-hidden="true" />
              }
              onClick={elegir}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

interface Props {
  momento: Momento
  /** El id de lo que se está registrando. */
  guardando: string | null
  onHabitual: (comida: Comida) => void
  onReciente: (registro: Registro) => void
  onArmar: () => void
}

/** Habituales y recientes del momento: un toque y queda registrado. */
export function LoDeSiempre({ momento, guardando, onHabitual, onReciente, onArmar }: Props) {
  const comidas = useComidas()
  const recientes = useRecientes(momento)
  /** Tocar «Ver las de otros momentos» lo hace desaparecer: el foco sigue en la primera que se sumó. */
  const [primeraDeOtras, setPrimeraDeOtras] = useState<string>()
  const todas = primeraDeOtras !== undefined

  const delMomento = [
    ...(comidas.data ?? []).filter((c) => c.momento === momento),
    ...(comidas.data ?? []).filter((c) => c.momento === null),
  ]
  const otras = (comidas.data ?? []).filter((c) => c.momento !== null && c.momento !== momento)
  const habituales = todas ? [...delMomento, ...otras] : delMomento
  // Una habitual recién comida ya está arriba.
  const yaEsta = (r: Registro) =>
    habituales.some((c) => c.id === r.comida_id && normalizar(c.nombre) === normalizar(r.nombre))
  const nuevas = (recientes.data ?? []).filter((r) => !yaEsta(r))
  const nadaDeNada = comidas.data?.length === 0 && recientes.data?.length === 0

  const enElMomento = ETIQUETA_DEL_MOMENTO[momento].toLowerCase()

  if (nadaDeNada) {
    return (
      <EstadoVacio
        className="py-8"
        icono={Utensils}
        titulo={`Todavía no hay nada para repetir en ${enElMomento}`}
        ayuda="Lo que registres en este momento va a aparecer acá, para volver a anotarlo con un toque. Si cambiás el momento, ves lo de ese."
        accion={
          <Button variant="tonal" onClick={onArmar}>
            Buscar alimentos
          </Button>
        }
      />
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <Consulta
        consulta={comidas}
        siFalla="No pudimos traer tus comidas habituales"
        cargando={<EsqueletoLista filas={2} />}
      >
        {() => (
          <>
            <Opciones
              titulo="Habituales"
              guardando={guardando}
              enfocar={primeraDeOtras}
              opciones={habituales.map((c) => ({
                id: c.id,
                nombre: c.nombre,
                detalle: describirComida(c),
                elegir: () => onHabitual(c),
              }))}
            />
            {!todas && otras.length > 0 ? (
              <Button
                variant="text"
                className="self-start"
                onClick={() => setPrimeraDeOtras(otras[0].id)}
              >
                Ver las habituales de otros momentos ({otras.length})
              </Button>
            ) : null}
          </>
        )}
      </Consulta>
      <Consulta
        consulta={recientes}
        siFalla="No pudimos traer lo último que registraste"
        cargando={<EsqueletoLista filas={2} />}
      >
        {() => (
          <Opciones
            titulo={`Lo último en ${enElMomento}`}
            guardando={guardando}
            opciones={nuevas.map((r) => ({
              id: r.id,
              nombre: r.nombre,
              detalle: describirRegistro(r),
              elegir: () => onReciente(r),
            }))}
          />
        )}
      </Consulta>
    </div>
  )
}
