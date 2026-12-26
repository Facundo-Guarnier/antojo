import { Plus, Search, Utensils } from 'lucide-react'
import { useMemo, useRef, type KeyboardEvent, type Ref } from 'react'
import { EsqueletoLista } from '@/components/esqueleto-lista'
import { EstadoError } from '@/components/estado-error'
import { EstadoVacio } from '@/components/estado-vacio'
import { Button } from '@/components/ui/button'
import { ListItem } from '@/components/ui/list-item'
import { SearchBar } from '@/components/ui/search-bar'
import {
  buscarAlimentos,
  esPropio,
  ETIQUETA_DEL_ESTADO,
  normalizar,
  useAlimentos,
  type Alimento,
} from '@/datos/alimentos'
import { causaDeError } from '@/lib/causa-de-error'

interface Props {
  texto: string
  onTexto: (texto: string) => void
  onElegir: (alimento: Alimento) => void
  /** «No está»: recibe lo que se buscó, para el nombre del alimento nuevo. */
  onCrear: (texto: string) => void
  /** Se muestra y se anuncia mientras no hay nada escrito. */
  aviso?: string
  /** El campo, para devolverle el foco. */
  ref?: Ref<HTMLInputElement>
}

/** Los mejores vienen primero: con más que esto conviene escribir otra letra. */
const MAXIMO_A_LA_VISTA = 20

function detalleDe(alimento: Alimento): string {
  const estado = ETIQUETA_DEL_ESTADO[alimento.estado]
  // Uno propio no lo revisa nadie más: decir de quién es sirve más que «sin revisar».
  if (esPropio(alimento)) return `${estado} · cargado por vos`
  return alimento.revision === 'sin_revisar' ? `${estado} · sin revisar` : estado
}

/**
 * Busca en el catálogo y en lo propio. Los resultados son una lista común de botones y no un `combobox`: van en la página,
 * debajo del campo, y así los lee cualquier lector de pantalla. Las flechas recorren campo y resultados; Enter baja al
 * primero sin elegirlo, porque «arroz» puede ser crudo o cocido.
 */
export function BuscadorDeAlimentos({ texto, onTexto, onElegir, onCrear, aviso, ref }: Props) {
  const { data, error, isError, fetchStatus, refetch } = useAlimentos()
  const contenedor = useRef<HTMLDivElement>(null)
  const buscado = texto.trim()
  const buscando = normalizar(texto) !== ''
  const encontrados = useMemo(
    () => (data && buscando ? buscarAlimentos(data, texto) : []),
    [data, buscando, texto]
  )
  const visibles = encontrados.slice(0, MAXIMO_A_LA_VISTA)
  // Sin conexión, la consulta queda en pausa y no avisa: sin esto cargaría para siempre.
  const enPausa = !data && fetchStatus === 'paused'
  const fallo = !data && (isError || enPausa)
  const cargando = !data && !fallo

  function mover(evento: KeyboardEvent<HTMLElement>) {
    const enElCampo = evento.currentTarget instanceof HTMLInputElement
    const baja = evento.key === 'ArrowDown' || (enElCampo && evento.key === 'Enter')
    if (evento.nativeEvent.isComposing || (!baja && evento.key !== 'ArrowUp')) return
    // Enter también enviaría el formulario que lo contiene.
    evento.preventDefault()
    const paradas = [
      ...(contenedor.current?.querySelectorAll<HTMLElement>('input, [data-resultado]') ?? []),
    ]
    paradas[paradas.indexOf(evento.currentTarget) + (baja ? 1 : -1)]?.focus()
  }

  function estado(): string {
    if (fallo) return ''
    if (!buscando) return aviso ?? ''
    if (cargando) return 'Cargando los alimentos…'
    if (encontrados.length === 0) return 'Sin resultados'
    if (encontrados.length > visibles.length) {
      return `Los primeros ${visibles.length} de ${encontrados.length}. Escribí algo más para acotar.`
    }
    return encontrados.length === 1 ? '1 resultado' : `${encontrados.length} resultados`
  }

  return (
    <div ref={contenedor} className="flex flex-col gap-2">
      <SearchBar
        ref={ref}
        aria-label="Buscar un alimento para agregar"
        placeholder="Agregar un alimento"
        leadingIcon={<Search />}
        value={texto}
        onChange={(e) => onTexto(e.target.value)}
        onClear={() => onTexto('')}
        onKeyDown={mover}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
      />
      {/* Siempre una línea: si creciera o desapareciera, los botones de abajo se correrían al tocarlos. */}
      <p role="status" className="min-h-5 truncate px-4 text-m3-body-sm text-on-surface-variant">
        {estado()}
      </p>

      {fallo ? (
        <EstadoError
          className="py-6"
          causa={enPausa ? 'sin-conexion' : causaDeError(error)}
          mensaje="No pudimos traer los alimentos"
          onReintentar={() => void refetch()}
        />
      ) : null}

      {cargando && buscando ? <EsqueletoLista filas={3} /> : null}

      {data && (buscando ? encontrados.length === 0 : data.length === 0) ? (
        <EstadoVacio
          className="py-6"
          icono={Utensils}
          titulo={buscando ? `No encontramos «${buscado}»` : 'Todavía no hay alimentos'}
          ayuda={
            buscando
              ? 'Probá con otro nombre, o cargalo con los datos que tengas.'
              : 'Cargá el primero con los datos que tengas.'
          }
          accion={
            <Button
              type="button"
              variant="tonal"
              data-resultado=""
              onKeyDown={mover}
              onClick={() => onCrear(buscado)}
            >
              <Plus aria-hidden="true" />
              Crear alimento
            </Button>
          }
        />
      ) : null}

      {visibles.length > 0 ? (
        <div className="overflow-hidden rounded-lg bg-surface-container">
          <ul aria-label="Resultados">
            {visibles.map((alimento) => (
              <li key={alimento.id}>
                <ListItem
                  data-resultado=""
                  className="focus-visible:ring-inset"
                  // El nombre entero: lo que se corta suele ser lo que distingue a uno de otro.
                  headline={<span className="block whitespace-normal">{alimento.nombre}</span>}
                  supporting={detalleDe(alimento)}
                  trailing={<Plus className="size-5" aria-hidden="true" />}
                  // El foco no sale del campo al tocar: el teclado del teléfono no se cierra y se vuelve a abrir.
                  onMouseDown={(e) => e.preventDefault()}
                  onKeyDown={mover}
                  onClick={() => onElegir(alimento)}
                />
              </li>
            ))}
          </ul>
          <ListItem
            data-resultado=""
            className="border-t border-outline-variant focus-visible:ring-inset"
            headline="¿No está? Crear alimento"
            onKeyDown={mover}
            onClick={() => onCrear(buscado)}
          />
        </div>
      ) : null}
    </div>
  )
}
