import { Archive, Search, Utensils } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EstadoVacio } from '@/components/estado-vacio'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { ListItem } from '@/components/ui/list-item'
import { SearchBar } from '@/components/ui/search-bar'
import {
  buscarAlimentos,
  esPropio,
  ETIQUETA_DEL_ESTADO,
  useAlimentos,
  useAlimentosArchivados,
  type Alimento,
} from '@/datos/alimentos'
import { marcaDelAlimento } from '@/paginas/comidas/alimentos/fuentes'
import { useAccionesDeAlimento } from '@/paginas/comidas/alimentos/useAccionesDeAlimento'
import { Carga } from '@/paginas/comidas/Carga'
import { FilaArchivada } from '@/paginas/comidas/FilaArchivada'
import { escribirValor } from '@/paginas/comidas/nutrientes'
import { useOcultarNumeros } from '@/paginas/comidas/useOcultarNumeros'

const POR_TANDA = 50
/** Un filtro por letra llenaría el historial, y Safari corta los cambios de dirección muy seguidos. */
const ESPERA_DE_LA_DIRECCION = 300

type Filtro = 'todos' | 'propios' | 'archivados'
const leerFiltro = (v: string | null): Filtro =>
  v === 'propios' || v === 'archivados' ? v : 'todos'

const cuantos = (n: number) => (n === 1 ? '1 alimento' : `${n} alimentos`)

/** El catálogo y lo propio: buscar, filtrar y abrir el detalle. */
export function ListaDelCatalogo() {
  const [parametros, setParametros] = useSearchParams()
  const filtro = leerFiltro(parametros.get('ver'))
  const [texto, setTexto] = useState(parametros.get('q') ?? '')

  const enLaDireccion = parametros.get('q') ?? ''
  useEffect(() => {
    if (texto.trim() === enLaDireccion) return
    const espera = setTimeout(() => {
      setParametros(
        (p) => {
          if (texto.trim()) p.set('q', texto.trim())
          else p.delete('q')
          return p
        },
        { replace: true, preventScrollReset: true }
      )
    }, ESPERA_DE_LA_DIRECCION)
    return () => clearTimeout(espera)
    // `setParametros` cambia con cada dirección: como dependencia, la escribiría en bucle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto])

  const filtrar = (nuevo: Filtro) =>
    setParametros(
      (p) => {
        if (nuevo === filtro || nuevo === 'todos') p.delete('ver')
        else p.set('ver', nuevo)
        return p
      },
      { replace: true, preventScrollReset: true }
    )

  return (
    <div className="flex flex-col gap-3">
      <SearchBar
        aria-label="Buscar en los alimentos"
        placeholder="Buscar un alimento"
        leadingIcon={<Search />}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onClear={() => setTexto('')}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
      />
      <div role="group" aria-label="Filtros" className="flex flex-wrap gap-2">
        <Chip variant="filter" selected={filtro === 'propios'} onClick={() => filtrar('propios')}>
          Cargados por vos
        </Chip>
        <Chip
          variant="filter"
          selected={filtro === 'archivados'}
          onClick={() => filtrar('archivados')}
        >
          Archivados
        </Chip>
      </div>
      {filtro === 'archivados' ? (
        <Archivados texto={texto} />
      ) : (
        <Vigentes key={filtro} texto={texto} soloPropios={filtro === 'propios'} />
      )}
    </div>
  )
}

function BotonCargar({ texto }: { texto: string }) {
  const buscado = texto.trim()
  return (
    <Button asChild variant="tonal">
      <Link
        to={`/comidas/alimentos/nuevo${buscado ? `?nombre=${encodeURIComponent(buscado)}` : ''}`}
      >
        Crear alimento
      </Link>
    </Button>
  )
}

function Vigentes({ texto, soloPropios }: { texto: string; soloPropios: boolean }) {
  const consulta = useAlimentos()
  const ocultarNumeros = useOcultarNumeros()
  const [tope, setTope] = useState(POR_TANDA)
  const { data } = consulta
  const candidatos = useMemo(
    () => (soloPropios ? (data ?? []).filter(esPropio) : (data ?? [])),
    [data, soloPropios]
  )
  const encontrados = useMemo(() => buscarAlimentos(candidatos, texto), [candidatos, texto])

  return (
    <Carga consulta={consulta} siFalla="No pudimos traer los alimentos" filas={6}>
      {() => {
        if (encontrados.length === 0) {
          const nadaCargado = candidatos.length === 0
          return (
            <EstadoVacio
              className="py-12"
              icono={Utensils}
              titulo={
                !nadaCargado
                  ? `No encontramos «${texto.trim()}»`
                  : soloPropios
                    ? 'Todavía no cargaste alimentos'
                    : 'Todavía no hay alimentos'
              }
              ayuda="Podés cargar uno con los datos de la etiqueta. Lo que no sepas queda sin dato."
              accion={<BotonCargar texto={texto} />}
            />
          )
        }
        return (
          <>
            <p role="status" className="px-4 text-m3-body-sm text-on-surface-variant">
              {cuantos(encontrados.length)}
              {ocultarNumeros ? '' : ' · calorías cada 100 g'}
            </p>
            <ul className="overflow-hidden rounded-lg bg-surface-container">
              {encontrados.slice(0, tope).map((a) => (
                <li key={a.id}>
                  <ListItem
                    asChild
                    className="focus-visible:ring-inset"
                    // El nombre entero: lo que se corta suele ser lo que distingue a uno de otro.
                    headline={<span className="block whitespace-normal">{a.nombre}</span>}
                    supporting={detalleDe(a)}
                    trailing={ocultarNumeros ? undefined : escribirValor('kcal', a.kcal)}
                  >
                    <Link to={`/comidas/alimentos/${a.id}`} />
                  </ListItem>
                </li>
              ))}
            </ul>
            {encontrados.length > tope ? (
              <Button
                variant="tonal"
                className="self-center"
                onClick={() => setTope((n) => n + POR_TANDA)}
              >
                Ver más
              </Button>
            ) : null}
          </>
        )
      }}
    </Carga>
  )
}

const detalleDe = (alimento: Alimento) =>
  [ETIQUETA_DEL_ESTADO[alimento.estado], marcaDelAlimento(alimento)].filter(Boolean).join(' · ')

function Archivados({ texto }: { texto: string }) {
  const consulta = useAlimentosArchivados()
  const { dialogo, archivar, borrar } = useAccionesDeAlimento()
  const lista = useRef<HTMLDivElement>(null)
  /** La fila que tenía el foco desaparece. */
  const alTerminar = (hecho: boolean) => {
    if (hecho) lista.current?.focus()
  }

  return (
    <div
      ref={lista}
      tabIndex={-1}
      role="group"
      aria-label="Alimentos archivados"
      className="focus-visible:outline-hidden"
    >
      <Carga consulta={consulta} siFalla="No pudimos traer los archivados">
        {(archivados) => {
          const encontrados = buscarAlimentos(archivados, texto)
          if (encontrados.length === 0) {
            return (
              <EstadoVacio
                className="py-12"
                icono={Archive}
                titulo={
                  archivados.length === 0
                    ? 'No hay alimentos archivados'
                    : `No encontramos «${texto.trim()}» entre los archivados`
                }
                ayuda="Archivar uno lo saca de las búsquedas sin tocar lo que ya registraste."
              />
            )
          }
          return (
            <ul className="flex flex-col gap-3">
              {encontrados.map((a) => (
                <FilaArchivada
                  key={a.id}
                  nombre={a.nombre}
                  detalle={ETIQUETA_DEL_ESTADO[a.estado]}
                  onRecuperar={() => void archivar(a, false).then(alTerminar)}
                  onBorrar={() => void borrar(a).then(alTerminar)}
                />
              ))}
            </ul>
          )
        }}
      </Carga>
      {dialogo}
    </div>
  )
}
