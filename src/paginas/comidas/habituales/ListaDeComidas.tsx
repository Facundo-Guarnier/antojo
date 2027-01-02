import { Archive, CookingPot } from 'lucide-react'
import { useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EstadoVacio } from '@/components/estado-vacio'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { esReceta, useComidas, useComidasArchivadas, type Comida } from '@/datos/comidas'
import { Carga } from '@/paginas/comidas/Carga'
import { FilaArchivada } from '@/paginas/comidas/FilaArchivada'
import { TarjetaDeComida } from '@/paginas/comidas/habituales/TarjetaDeComida'
import { useAccionesDeComida } from '@/paginas/comidas/habituales/useAccionesDeComida'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'
import { useOcultarNumeros } from '@/paginas/comidas/useOcultarNumeros'

const TEXTOS = {
  habituales: {
    vigentes: 'Comidas habituales',
    archivadas: 'Comidas archivadas',
    vacia: 'Todavía no tenés comidas habituales',
    ayuda: 'Armá una con lo que comés seguido y después la registrás con un toque.',
    crear: 'Crear comida',
    a: '/comidas/nueva',
    sinArchivadas: 'No hay comidas archivadas',
  },
  recetas: {
    vigentes: 'Recetas',
    archivadas: 'Recetas archivadas',
    vacia: 'Todavía no tenés recetas',
    ayuda:
      'Anotá una con sus ingredientes y cuántas porciones rinde. Al cocinarla, ves cuántas quedan.',
    crear: 'Crear receta',
    a: '/comidas/nueva?tipo=receta',
    sinArchivadas: 'No hay recetas archivadas',
  },
}
type Tipo = keyof typeof TEXTOS

const delTipo = (comidas: Comida[], tipo: Tipo) =>
  comidas.filter((c) => esReceta(c) === (tipo === 'recetas'))

type Accion = (comida: Comida) => void

interface Props {
  tipo: Tipo
  /** `origen` es el botón al que vuelve el foco al cerrar la hoja. */
  onCocinar?: (comida: Comida, origen: HTMLElement | null) => void
}

/** Las habituales o las recetas: las favoritas primero. */
export function ListaDeComidas({ tipo, onCocinar }: Props) {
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
          // Se ve de 32 px y se toca en 48.
          className="[&>button]:after:-inset-y-[9px]"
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
        aria-label={TEXTOS[tipo][archivadas ? 'archivadas' : 'vigentes']}
        className="focus-visible:outline-hidden"
      >
        {archivadas ? (
          <Archivadas
            tipo={tipo}
            onRecuperar={(c) => void archivar(c, false).then(alTerminar)}
            onBorrar={(c) => void borrar(c).then(alTerminar)}
          />
        ) : (
          <Vigentes
            tipo={tipo}
            onCocinar={onCocinar}
            onArchivar={(c) => void archivar(c, true).then(alTerminar)}
            onBorrar={(c) => void borrar(c).then(alTerminar)}
          />
        )}
      </div>
      {dialogo}
    </div>
  )
}

function Vigentes({
  tipo,
  onCocinar,
  onArchivar,
  onBorrar,
}: Props & { onArchivar: Accion; onBorrar: Accion }) {
  const ocultarNumeros = useOcultarNumeros()
  const textos = TEXTOS[tipo]
  return (
    <Carga consulta={useComidas()} siFalla="No pudimos traer tus comidas">
      {(todas) =>
        delTipo(todas, tipo).length === 0 ? (
          <EstadoVacio
            className="py-12"
            icono={CookingPot}
            titulo={textos.vacia}
            ayuda={textos.ayuda}
            accion={
              <Button asChild variant="tonal" size="lg">
                <Link to={textos.a}>{textos.crear}</Link>
              </Button>
            }
          />
        ) : (
          <ul className="grid grid-cols-1 gap-3 min-[840px]:grid-cols-2 min-[1200px]:grid-cols-3">
            {delTipo(todas, tipo).map((c) => (
              <TarjetaDeComida
                key={c.id}
                comida={c}
                onCocinar={onCocinar}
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

function Archivadas({
  tipo,
  onRecuperar,
  onBorrar,
}: {
  tipo: Tipo
  onRecuperar: Accion
  onBorrar: Accion
}) {
  return (
    <Carga consulta={useComidasArchivadas()} siFalla="No pudimos traer las archivadas">
      {(todas) =>
        delTipo(todas, tipo).length === 0 ? (
          <EstadoVacio
            className="py-12"
            icono={Archive}
            titulo={TEXTOS[tipo].sinArchivadas}
            ayuda="Archivar una la saca de la lista sin borrarla."
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {delTipo(todas, tipo).map((c) => (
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
