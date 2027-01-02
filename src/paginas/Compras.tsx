import { CalendarSync, Share2, ShoppingBasket } from 'lucide-react'
import { useState } from 'react'
import { EstadoVacio } from '@/components/estado-vacio'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import { Button } from '@/components/ui/button'
import { useCuenta } from '@/datos/escritura'
import { useLista } from '@/datos/lista'
import { diaDeHoy } from '@/lib/dia'
import { compartirLista } from '@/paginas/compras/compartirLista'
import { HojaDeArmar } from '@/paginas/compras/HojaDeArmar'
import { ListaDeCompras } from '@/paginas/compras/ListaDeCompras'
import { escribirRango } from '@/paginas/compras/rangos'
import { cerrarAvisos } from '@/paginas/hoy/avisos'
import { useAhora } from '@/paginas/hoy/useAhora'

/** La lista de compras. Lo mismo, sin conexión y sin la app alrededor, es `ListaSinConexion`. */
export default function Compras() {
  const hoy = diaDeHoy(undefined, useAhora())
  const { vista, acciones } = useLista(useCuenta())
  const [hoja, setHoja] = useState<{ vez: number; origen: HTMLElement | null } | null>(null)
  const { lista, items } = vista
  const hayLista = lista !== null

  const abrirHoja = (origen: HTMLElement) => {
    cerrarAvisos()
    setHoja((h) => ({ vez: (h?.vez ?? 0) + 1, origen }))
  }

  return (
    <PaginaAntojo
      title="Compras"
      tituloDeLaPestana="Compras"
      ancho="lectura"
      subtitle={
        lista
          ? `Para el ${escribirRango(lista)}${lista.hasta < hoy ? ' (ya pasó)' : ''}`
          : undefined
      }
    >
      {vista.cargada ? (
        <div className="mb-2 flex flex-wrap items-center gap-2">
          {hayLista ? (
            <Button
              variant="tonal"
              size="lg"
              multilinea
              className="px-5"
              onClick={(e) => abrirHoja(e.currentTarget)}
            >
              <CalendarSync aria-hidden="true" />
              Actualizar con el plan
            </Button>
          ) : null}
          {items.some((i) => !i.quitado && i.tachado_en === null) ? (
            <Button
              variant="text"
              size="lg"
              className="px-4"
              onClick={() => void compartirLista(items)}
            >
              <Share2 aria-hidden="true" />
              Compartir
            </Button>
          ) : null}
        </div>
      ) : null}
      <ListaDeCompras
        vista={vista}
        acciones={acciones}
        siNoHayNada={
          hayLista ? (
            <EstadoVacio
              className="py-6"
              icono={ShoppingBasket}
              titulo="No hay nada para comprar"
              ayuda="Lo planeado para esos días no suma ingredientes. Podés agregar lo que quieras acá arriba."
            />
          ) : null
        }
      />
      {vista.cargada && !hayLista ? (
        <EstadoVacio
          className="py-6"
          icono={ShoppingBasket}
          titulo="Todavía no armaste la lista"
          ayuda="Sale de las comidas que planeaste en Semana. También podés anotar lo que quieras acá arriba."
          accion={
            <Button size="lg" onClick={(e) => abrirHoja(e.currentTarget)}>
              Armar la lista
            </Button>
          }
        />
      ) : null}
      {hoja ? (
        <HojaDeArmar
          key={hoja.vez}
          lista={lista}
          hayLista={hayLista}
          sinRed={vista.sinRed}
          hoy={hoy}
          origen={hoja.origen}
          rearmar={acciones.rearmar}
        />
      ) : null}
    </PaginaAntojo>
  )
}
