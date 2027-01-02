import { ShoppingBasket } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { EsqueletoLista } from '@/components/esqueleto-lista'
import { EstadoError } from '@/components/estado-error'
import { EstadoVacio } from '@/components/estado-vacio'
import { Button } from '@/components/ui/button'
import { cardVariants } from '@/components/ui/card'
import type { AccionesDeLaLista, ItemDeLista, VistaDeLaLista } from '@/datos/lista'
import { causaDeError } from '@/lib/causa-de-error'
import { cn } from '@/lib/utils'
import { AgregarAMano } from '@/paginas/compras/AgregarAMano'
import { Desplegable } from '@/paginas/compras/Desplegable'
import { EstadoDeLaLista } from '@/paginas/compras/EstadoDeLaLista'
import { HojaDeCorregir } from '@/paginas/compras/HojaDeCorregir'
import { RenglonDeCompra } from '@/paginas/compras/RenglonDeCompra'
import { idDelRenglon, separar } from '@/paginas/compras/secciones'
import { avisar, cerrarAvisos } from '@/paginas/hoy/avisos'
import { useRescateDelFoco } from '@/paginas/hoy/useRescateDelFoco'
import { ID_DE_LA_ZONA } from '@/paginas/hoy/volverElFoco'

const TARJETA = cn(
  cardVariants({ variant: 'tonal' }),
  'divide-y divide-outline-variant overflow-hidden'
)

interface Props {
  vista: VistaDeLaLista
  acciones: AccionesDeLaLista
  /** Qué ofrecer si nunca se armó. */
  siNoHayNada: ReactNode
}

/** La lista y lo que se puede hacer con ella, igual con y sin conexión. */
export function ListaDeCompras({ vista, acciones, siNoHayNada }: Props) {
  const zona = useRef<HTMLDivElement>(null)
  /** Al tachar, el renglón se va a otra parte: el foco sigue en el de al lado. */
  const vecino = useRef<string | null>(null)
  const alEnfocar = useRescateDelFoco(
    vista.items,
    () => document.getElementById(idDelRenglon(vecino.current ?? '')) ?? zona.current
  )
  const [anuncio, setAnuncio] = useState('')
  const [corrigiendo, setCorrigiendo] = useState<{
    vez: number
    item: ItemDeLista
    origen: HTMLElement | null
  } | null>(null)

  if (!vista.cargada) {
    if (vista.error) {
      return (
        <EstadoError
          className="py-12"
          causa={vista.sinRed ? 'sin-conexion' : causaDeError(vista.error)}
          mensaje="No pudimos traer tu lista"
          onReintentar={acciones.reintentar}
        />
      )
    }
    return (
      <div aria-busy="true">
        <p role="status" className="sr-only">
          Cargando…
        </p>
        <EsqueletoLista filas={6} />
      </div>
    )
  }

  const { porComprar, tachados, quitados } = separar(vista.items)
  const faltan = porComprar.flatMap((s) => s.items)

  function recordarVecino({ id }: ItemDeLista) {
    const grupo = faltan.some((i) => i.id === id) ? faltan : tachados
    const lugar = grupo.findIndex((i) => i.id === id)
    vecino.current = (grupo[lugar + 1] ?? grupo[lugar - 1])?.id ?? null
  }

  const delRenglon = {
    onTachar: (item: ItemDeLista, tachar: boolean) => {
      recordarVecino(item)
      if (tachar) acciones.tachar(item)
      else acciones.destachar(item)
      setAnuncio(tachar ? `Tachaste ${item.nombre}.` : `${item.nombre} volvió a la lista.`)
    },
    onCorregir: (item: ItemDeLista, origen: HTMLElement | null) => {
      cerrarAvisos()
      setCorrigiendo((c) => ({ vez: (c?.vez ?? 0) + 1, item, origen }))
    },
    onQuitar: (item: ItemDeLista) => {
      recordarVecino(item)
      const deshacer = acciones.quitar(item)
      avisar(`Quitaste «${item.nombre}».`, { action: { label: 'Deshacer', onClick: deshacer } })
    },
  }
  const renglones = (items: readonly ItemDeLista[]) =>
    items.map((item) => <RenglonDeCompra key={item.id} item={item} {...delRenglon} />)

  return (
    <>
      <EstadoDeLaLista vista={vista} onReintentar={acciones.reintentar} />
      <AgregarAMano onAgregar={acciones.agregar} />
      <div
        ref={zona}
        id={ID_DE_LA_ZONA}
        role="group"
        aria-label="La lista"
        tabIndex={-1}
        className="flex min-w-0 flex-col gap-4 focus-visible:outline-hidden"
        onFocus={alEnfocar}
      >
        {vista.aOjo ? (
          <p className="px-1 text-m3-body-md text-on-surface-variant">
            {vista.aOjo === 1
              ? 'Una comida planeada a ojo no suma: no sabemos qué lleva.'
              : `${vista.aOjo} comidas planeadas a ojo no suman: no sabemos qué llevan.`}
          </p>
        ) : null}
        {vista.items.length === 0 ? siNoHayNada : null}
        {faltan.length === 0 && vista.items.length > 0 ? (
          <EstadoVacio
            className="py-6"
            icono={ShoppingBasket}
            titulo={tachados.length > 0 ? 'Ya está todo' : 'No queda nada para comprar'}
          />
        ) : null}
        {porComprar.map(({ rubro, etiqueta, items }) => (
          <section key={rubro} aria-labelledby={`rubro-${rubro}`}>
            <h2 id={`rubro-${rubro}`} className="mb-1 px-1 text-m3-title-sm text-primary">
              {etiqueta}
            </h2>
            <ul className={TARJETA}>{renglones(items)}</ul>
          </section>
        ))}
        {tachados.length > 0 ? (
          <Desplegable titulo={`Tachado (${tachados.length})`} abiertoAlPrincipio>
            <ul className={TARJETA}>{renglones(tachados)}</ul>
          </Desplegable>
        ) : null}
        {quitados.length > 0 ? (
          <Desplegable titulo={`Lo que quitaste (${quitados.length})`}>
            <ul className={TARJETA}>
              {quitados.map((item) => (
                <li
                  key={item.id}
                  className="flex min-h-14 flex-wrap items-center justify-between gap-x-2 py-1 pr-2 pl-4"
                >
                  <span className="min-w-0 wrap-break-word text-m3-body-lg">{item.nombre}</span>
                  <Button
                    variant="text"
                    size="lg"
                    className="ml-auto px-4"
                    aria-label={`Volver a traer ${item.nombre}`}
                    onClick={() => {
                      vecino.current = item.id
                      acciones.traer(item)
                    }}
                  >
                    Volver a traer
                  </Button>
                </li>
              ))}
            </ul>
          </Desplegable>
        ) : null}
      </div>
      <p role="status" className="sr-only">
        {anuncio}
      </p>
      {corrigiendo ? (
        <HojaDeCorregir
          key={corrigiendo.vez}
          item={corrigiendo.item}
          origen={corrigiendo.origen}
          onCorregir={acciones.corregir}
        />
      ) : null}
    </>
  )
}
