import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Toaster } from '@/components/ui/sonner'
import { motorDe } from '@/datos/lista/motor'
import { borrarCopias } from '@/lib/almacen-local'
import { sumarDias, diaDeHoy } from '@/lib/dia'
import { ProveedorTema } from '@/lib/proveedor-tema'
import { SesionContexto } from '@/lib/sesion'
import Compras from '@/paginas/Compras'
import { crearItem, crearServer, rechazo } from './_server'

let { server, base } = crearServer()
vi.mock('@/datos/lista/base', async (original) => ({
  ...(await original<typeof import('@/datos/lista/base')>()),
  exigirLaCuenta: (...a: [string]) => base.exigirLaCuenta(...a),
  traerLista: () => base.traerLista(),
  subirCambio: (...a: Parameters<typeof base.subirCambio>) => base.subirCambio(...a),
  armar: (...a: Parameters<typeof base.armar>) => base.armar(...a),
}))

const HOY = diaDeHoy()
let apagar = () => {}

beforeEach(() => {
  ;({ server, base } = crearServer())
  server.lista = { desde: HOY, hasta: sumarDias(HOY, 3), armada_en: '2026-03-09T12:00:00Z' }
  server.items = [
    crearItem('Tomate', { rubro: 'verduleria' }),
    crearItem('Arroz'),
    crearItem('Lentejas', { cocido: true }),
  ]
})
afterEach(() => {
  apagar()
  borrarCopias()
})

/** Cada prueba usa su cuenta: el motor de cada una queda en memoria. */
let vez = 0
function montar({ alDia = true } = {}) {
  const cuenta = `cuenta-${++vez}`
  server.sesion = cuenta
  const router = createMemoryRouter([{ path: '/', element: <Compras /> }])
  render(
    <ProveedorTema persistir={false}>
      <QueryClientProvider client={new QueryClient()}>
        <SesionContexto.Provider
          value={{
            usuario: { id: cuenta, email: 'ana@ejemplo.com' },
            cargando: false,
            error: null,
            reintentar: vi.fn(),
            cerrar: vi.fn(),
          }}
        >
          <RouterProvider router={router} />
          <Toaster />
        </SesionContexto.Provider>
      </QueryClientProvider>
    </ProveedorTema>
  )
  if (alDia) apagar = motorDe(cuenta).encender()
  return motorDe(cuenta)
}
const item = (nombre: string) => screen.findByRole('checkbox', { name: new RegExp(nombre) })
const elegir = async (nombre: string, accion: string) => {
  await userEvent.click(screen.getByRole('button', { name: `Acciones de ${nombre}` }))
  await userEvent.click(await screen.findByRole('menuitem', { name: accion }))
}

it('tachar lo manda abajo y se guarda; tocarlo de nuevo lo trae', async () => {
  montar()
  expect(await item('Lentejas')).toHaveAccessibleName(/peso ya cocido/)
  await userEvent.click(await item('Tomate'))
  expect(await item('Tomate')).toBeChecked()
  expect(screen.getByText('Tachado (1)')).toBeVisible()
  expect(screen.queryByRole('heading', { name: 'Verdulería' })).toBeNull()
  await waitFor(() => expect(server.recibidos).toHaveLength(1))
  await userEvent.click(await item('Tomate'))
  expect(await item('Tomate')).not.toBeChecked()
  expect(screen.getByRole('heading', { name: 'Verdulería' })).toBeVisible()
})

it('la pantalla trae la lista aunque no haya llegado lo que la pone al día de fondo', async () => {
  montar({ alDia: false })
  expect(await item('Tomate')).toBeVisible()
})

it('se agrega con Enter y se sigue escribiendo', async () => {
  montar()
  await item('Tomate')
  const campo = screen.getByLabelText('Qué falta')
  await userEvent.type(screen.getByLabelText('Cantidad'), '2 rollos')
  await userEvent.type(campo, 'Papel de cocina{Enter}')
  expect(campo).toHaveFocus()
  expect(campo).toHaveValue('')
  await userEvent.type(campo, 'Sal{Enter}')
  expect(await item('Papel de cocina')).toHaveAccessibleName(/2 rollos/)
  expect(await item('Sal')).toBeVisible()
  await waitFor(() => expect(server.items).toHaveLength(5))
})

it('quitar se deshace, y lo quitado se puede volver a traer', async () => {
  montar()
  await item('Arroz')
  await elegir('Arroz', 'Quitar de la lista')
  expect(screen.queryByRole('checkbox', { name: /Arroz/ })).toBeNull()
  await userEvent.click(await screen.findByRole('button', { name: 'Deshacer' }))
  expect(await item('Arroz')).toBeVisible()
  await elegir('Arroz', 'Quitar de la lista')
  await userEvent.click(screen.getByText('Lo que quitaste (1)'))
  await userEvent.click(screen.getByRole('button', { name: 'Volver a traer Arroz' }))
  expect(await item('Arroz')).toBeVisible()
})

it('corregir la cantidad, y volver a la del plan', async () => {
  montar()
  await item('Arroz')
  await elegir('Arroz', 'Corregir la cantidad')
  await userEvent.type(
    await within(await screen.findByRole('dialog')).findByLabelText('Cantidad'),
    '1 paquete{Enter}'
  )
  expect(await item('Arroz')).toHaveAccessibleName(/1 paquete/)
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await elegir('Arroz', 'Corregir la cantidad')
  await userEvent.click(await screen.findByRole('button', { name: 'Usar la del plan' }))
  expect(await item('Arroz')).toHaveAccessibleName(/unos 300 g/)
})

it('si hace falta más de lo comprado, vuelve a la lista y lo dice', async () => {
  server.items = [
    crearItem('Arroz', { tachado_en: '2026-03-10T10:00:00Z', tachado_gramos: 300, gramos: 500 }),
  ]
  montar()
  const arroz = await item('Arroz')
  expect(arroz).not.toBeChecked()
  expect(arroz).toHaveAccessibleName(/Compraste para 300 g, ahora hacen falta 500 g/)
  await userEvent.click(arroz)
  await waitFor(() => expect(server.items[0].tachado_gramos).toBe(500))
  expect(await item('Arroz')).toBeChecked()
})

it('sin conexión dice cuántos cambios faltan subir, y no deja armarla', async () => {
  const motor = montar()
  await item('Tomate')
  server.red = false
  await userEvent.click(await item('Tomate'))
  await userEvent.click(await item('Arroz'))
  await motor.sincronizar()
  expect(await screen.findByText('Sin conexión: 2 cambios para subir')).toBeVisible()
  await userEvent.click(screen.getByRole('button', { name: 'Actualizar con el plan' }))
  const hoja = within(await screen.findByRole('dialog'))
  expect(hoja.getByText(/hace falta conexión/)).toBeVisible()
  const actualizar = hoja.getByRole('button', { name: 'Actualizar con el plan' })
  expect(actualizar).toHaveAttribute('aria-disabled', 'true')
  await userEvent.click(actualizar)
  expect(base.armar).not.toHaveBeenCalled()
})

it('mientras arma, el botón no se deshabilita: perdería el foco', async () => {
  montar()
  await item('Tomate')
  await userEvent.click(screen.getByRole('button', { name: 'Actualizar con el plan' }))
  const hoja = within(await screen.findByRole('dialog'))
  let fallar = (_: Error) => {}
  base.armar.mockReturnValue(new Promise((_, no) => (fallar = no)))
  const actualizar = hoja.getByRole('button', { name: 'Actualizar con el plan' })
  await userEvent.click(actualizar)
  expect(actualizar).toBeEnabled()
  expect(actualizar).toHaveAttribute('aria-busy', 'true')
  await userEvent.click(actualizar)
  expect(base.armar).toHaveBeenCalledTimes(1)
  fallar(rechazo())
  expect(await hoja.findByText(/^No pudimos armar la lista/)).toBeVisible()
  expect(actualizar).toHaveAttribute('aria-disabled', 'false')
})

it('con todo quitado dice que no queda nada para comprar', async () => {
  server.items = [crearItem('Arroz', { quitado: true })]
  montar()
  expect(await screen.findByText('No queda nada para comprar')).toBeVisible()
  expect(screen.getByText('Lo que quitaste (1)')).toBeVisible()
})

it('actualizar conserva; empezar de nuevo pregunta antes', async () => {
  montar()
  await item('Tomate')
  await userEvent.click(screen.getByRole('button', { name: 'Actualizar con el plan' }))
  let hoja = within(await screen.findByRole('dialog'))
  await userEvent.click(hoja.getByRole('button', { name: 'Actualizar con el plan' }))
  expect(await item('nuevo')).toBeInTheDocument()
  expect(server.pedidos).toEqual([expect.objectContaining({ desde: HOY, nueva: false })])
  expect(screen.getByText(/2 comidas planeadas a ojo no suman/)).toBeInTheDocument()

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await userEvent.click(screen.getByRole('button', { name: 'Actualizar con el plan' }))
  hoja = within(await screen.findByRole('dialog'))
  await userEvent.click(hoja.getByRole('button', { name: 'Empezar una lista nueva' }))
  const pregunta = await screen.findByRole('alertdialog')
  expect(server.pedidos).toHaveLength(1)
  await userEvent.click(within(pregunta).getByRole('button', { name: 'Empezar de nuevo' }))
  await waitFor(() => expect(server.pedidos[1]).toMatchObject({ nueva: true }))
})

it('sin lista ofrece armarla; si no se pudo traer, es un error y no una lista vacía', async () => {
  server.lista = null
  server.items = []
  montar()
  expect(await screen.findByRole('button', { name: 'Armar la lista' })).toBeVisible()
  apagar()
  document.body.innerHTML = ''
  base.traerLista.mockRejectedValue(rechazo())
  montar()
  expect(await screen.findByText('No pudimos traer tu lista')).toBeVisible()
  expect(screen.queryByText(/Todavía no armaste/)).toBeNull()
})
