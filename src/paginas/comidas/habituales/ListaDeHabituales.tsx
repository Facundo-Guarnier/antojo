import { Archive, CookingPot } from 'lucide-react'
import { useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EstadoVacio } from '@/components/estado-vacio'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { useComidas, useComidasArchivadas } from '@/datos/comidas'
import { Carga } from '@/paginas/comidas/Carga'
import { FilaArchivada } from '@/paginas/comidas/FilaArchivada'
import { TarjetaDeComida } from '@/paginas/comidas/habituales/TarjetaDeComida'
import { useAccionesDeComida } from '@/paginas/comidas/habituales/useAccionesDeComida'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'
import { useOcultarNumeros } from '@/paginas/comidas/useOcultarNumeros'

/** Las comidas que se repiten: las favoritas primero. */
export function ListaDeHabituales() {
  const [parametros, setParametros] = useSearchParams()
  const archivadas = parametros.get('ver') === 'archivadas'
  const { dialogo, archivar, borrar } = useAccionesDeComida()
  const lista = useRef<HTMLDivElement>(null)
  /** La tarjeta que tenía el foco desaparece. */
  const alTerminar = (hecho: boolean) => {
    if (hecho) lista.current?.focus()
  }

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Filtros" className="flex flex-wrap gap-2">
        <Chip
          variant="filter"
          selected={archivadas}
          onClick={() =>
            setParametros(
              (p) => {
                if (archivadas) p.delete('ver')
                else p.set('ver', 'archivadas')
                return p
              },
              { replace: true, preventScrollReset: true }
            )
          }
        >
          Archivadas
        </Chip>
      </div>
      <div
        ref={lista}
        tabIndex={-1}
        role="group"
        aria-label={archivadas ? 'Comidas archivadas' : 'Comidas habituales'}
        className="focus-visible:outline-hidden"
      >
        {archivadas ? (
          <Archivadas
            onRecuperar={(c) => void archivar(c, false).then(alTerminar)}
            onBorrar={(c) => void borrar(c).then(alTerminar)}
          />
        ) : (
          <Vigentes
            onArchivar={(c) => void archivar(c, true).then(alTerminar)}
            onBorrar={(c) => void borrar(c).then(alTerminar)}
          />
        )}
      </div>
      {dialogo}
    </div>
  )
}

type Accion = (comida: NonNullable<ReturnType<typeof useComidas>['data']>[number]) => void

function Vigentes({ onArchivar, onBorrar }: { onArchivar: Accion; onBorrar: Accion }) {
  const ocultarNumeros = useOcultarNumeros()
  return (
    <Carga consulta={useComidas()} siFalla="No pudimos traer tus comidas">
      {(comidas) =>
        comidas.length === 0 ? (
          <EstadoVacio
            className="py-12"
            icono={CookingPot}
            titulo="Todavía no tenés comidas habituales"
            ayuda="Armá una con lo que comés seguido y después la registrás con un toque."
            accion={
              <Button asChild variant="tonal">
                <Link to="/comidas/nueva">Crear comida</Link>
              </Button>
            }
          />
        ) : (
          <ul className="grid grid-cols-1 gap-3 min-[840px]:grid-cols-2 min-[1200px]:grid-cols-3">
            {comidas.map((c) => (
              <TarjetaDeComida
                key={c.id}
                comida={c}
                ocultarNumeros={ocultarNumeros}
                onArchivar={() => onArchivar(c)}
                onBorrar={() => onBorrar(c)}
              />
            ))}
          </ul>
        )
      }
    </Carga>
  )
}

function Archivadas({ onRecuperar, onBorrar }: { onRecuperar: Accion; onBorrar: Accion }) {
  return (
    <Carga consulta={useComidasArchivadas()} siFalla="No pudimos traer las archivadas">
      {(comidas) =>
        comidas.length === 0 ? (
          <EstadoVacio
            className="py-12"
            icono={Archive}
            titulo="No hay comidas archivadas"
            ayuda="Archivar una la saca de la lista sin borrarla."
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {comidas.map((c) => (
              <FilaArchivada
                key={c.id}
                nombre={c.nombre}
                detalle={c.momento ? ETIQUETA_DEL_MOMENTO[c.momento] : undefined}
                onRecuperar={() => onRecuperar(c)}
                onBorrar={() => onBorrar(c)}
              />
            ))}
          </ul>
        )
      }
    </Carga>
  )
}
