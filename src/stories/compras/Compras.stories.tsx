import type { Story } from '@ladle/react'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import type { AccionesDeLaLista, ItemDeLista, VistaDeLaLista } from '@/datos/lista'
import { diaDeHoy } from '@/lib/dia'
import { HojaDeArmar } from '@/paginas/compras/HojaDeArmar'
import { ListaDeCompras } from '@/paginas/compras/ListaDeCompras'
import { PantallaEnElShell } from '../_mocks/pantalla'

/** La lista de compras. Los datos son inventados y no se guarda nada: tocar un renglón no hace nada. */
export default { title: 'Páginas / Compras' }

const HOY = diaDeHoy()
const nada = () => undefined
const ACCIONES: AccionesDeLaLista = {
  tachar: nada,
  destachar: nada,
  agregar: nada,
  corregir: nada,
  quitar: () => nada,
  traer: nada,
  rearmar: async () => {},
  reintentar: nada,
}

const item = (nombre: string, cambios: Partial<ItemDeLista>): ItemDeLista => ({
  id: nombre,
  origen: 'plan',
  nombre,
  rubro: 'otros',
  gramos: 300,
  unidades: null,
  unidad: null,
  cocido: false,
  cantidad: null,
  tachado_en: null,
  tachado_gramos: null,
  quitado: false,
  created_at: '2026-03-09T12:00:00Z',
  ...cambios,
})
const TACHADO = { tachado_en: '2026-03-10T10:00:00Z', tachado_gramos: 300 }
const ITEMS = [
  item('Tomate', { rubro: 'verduleria', gramos: 450, unidades: 3, unidad: 'unidad mediana' }),
  item('Zanahoria', { rubro: 'verduleria' }),
  item('Garbanzos', { rubro: 'almacen', cocido: true }),
  item('Arroz integral largo fino de cocción rápida', {
    rubro: 'almacen',
    ...TACHADO,
    gramos: 1180,
  }),
  item('Yogur natural', { rubro: 'lacteos', cantidad: '2 potes' }),
  item('Servilletas', { origen: 'mano', gramos: null }),
  item('Cebolla', { rubro: 'verduleria', ...TACHADO }),
  item('Aceitunas', { rubro: 'almacen', quitado: true }),
]

const VISTA: VistaDeLaLista = {
  lista: { desde: HOY, hasta: HOY, armada_en: '2026-03-09T12:00:00Z' },
  items: ITEMS,
  aOjo: 2,
  cargada: true,
  error: null,
  pendientes: 0,
  fallo: null,
  sinRed: false,
}

const pantalla = (cambios: Partial<VistaDeLaLista> = {}) => (
  <PantallaEnElShell
    ruta="/compras"
    pantallas={[
      {
        path: '/compras',
        element: (
          <PaginaAntojo title="Compras" tituloDeLaPestana="Compras" ancho="lectura">
            <ListaDeCompras
              vista={{ ...VISTA, ...cambios }}
              acciones={ACCIONES}
              siNoHayNada={null}
            />
          </PaginaAntojo>
        ),
      },
    ]}
  />
)

export const ConDatos: Story = () => pantalla()
export const SinConexion: Story = () => pantalla({ sinRed: true, pendientes: 3, fallo: 'red' })
export const TodoComprado: Story = () =>
  pantalla({ items: ITEMS.slice(0, 3).map((i) => ({ ...i, ...TACHADO, gramos: 300 })), aOjo: 0 })
export const TodoQuitado: Story = () =>
  pantalla({ items: ITEMS.slice(0, 3).map((i) => ({ ...i, quitado: true })) })
export const Cargando: Story = () => pantalla({ cargada: false })
export const ConError: Story = () =>
  pantalla({ cargada: false, error: Object.assign(new Error('503'), { status: 503 }) })

const hoja = (hayLista: boolean) => (
  <PantallaEnElShell
    ruta="/compras"
    pantallas={[
      {
        path: '/compras',
        element: (
          <HojaDeArmar
            lista={null}
            hayLista={hayLista}
            sinRed={false}
            hoy={HOY}
            origen={null}
            rearmar={ACCIONES.rearmar}
          />
        ),
      },
    ]}
  />
)
export const Armar: Story = () => hoja(false)
export const Actualizar: Story = () => hoja(true)
