import { onlineManager, QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ListaDeAlimentos } from '@/components/alimentos/ListaDeAlimentos'
import {
  useListaDeAlimentos,
  type ListaEnEdicion,
} from '@/components/alimentos/useListaDeAlimentos'
import { claves } from '@/datos/claves'
import { crearClienteDeConsultas } from '@/lib/consultas'
import { CATALOGO } from '@/stories/alimentos/_ejemplos'
import { ConSesion } from '@/stories/_mocks/sesion'

const { pedir } = vi.hoisted(() => ({ pedir: vi.fn<() => Promise<Response>>() }))
vi.mock('@/lib/supabase', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  return {
    supabase: createClient('http://base.prueba', 'clave', {
      db: { schema: 'antojo' },
      auth: { persistSession: false },
      global: { fetch: () => pedir() },
    }),
  }
})

let consultas: QueryClient
let lista: ListaEnEdicion
const alCrear = vi.fn()
const alEnviar = vi.fn()

function Pantalla({ ocultar }: { ocultar: boolean }) {
  const actual = useListaDeAlimentos()
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        alEnviar()
      }}
    >
      <ListaDeAlimentos
        lista={actual}
        ocultarNumeros={ocultar}
        onCrearAlimento={(texto) => {
          lista = actual
          alCrear(texto)
        }}
      />
      <pre data-testid="items">{JSON.stringify(actual.items)}</pre>
    </form>
  )
}

function montar({ sembrar = true, ocultar = false } = {}) {
  if (sembrar) consultas.setQueryData(claves.alimentos('u1'), CATALOGO)
  render(
    <QueryClientProvider client={consultas}>
      <ConSesion>
        <Pantalla ocultar={ocultar} />
      </ConSesion>
    </QueryClientProvider>
  )
  return userEvent.setup()
}
const campo = () => screen.getByRole('searchbox', { name: 'Buscar un alimento para agregar' })
const items = () => JSON.parse(screen.getByTestId('items').textContent ?? '') as unknown[] | null
const renglones = () =>
  within(screen.getByRole('list', { name: 'Alimentos agregados' })).getAllByRole('listitem')

beforeEach(() => {
  consultas = crearClienteDeConsultas()
  pedir.mockReset()
  alCrear.mockReset()
  alEnviar.mockReset()
})
afterEach(() => {
  onlineManager.setOnline(true)
})

it('agrega tres alimentos solo con el teclado, sin salir del campo ni enviar el formulario', async () => {
  const usuario = montar()
  await usuario.click(campo())
  await usuario.keyboard('arroz coc{Enter}{Enter}')
  expect(campo()).toHaveFocus()
  expect(campo()).toHaveValue('')
  await usuario.keyboard('AZUCAR{ArrowDown}{Enter}')
  await usuario.keyboard('huevo{ArrowDown}{Enter}')
  expect(campo()).toHaveFocus()
  expect(items()).toMatchObject([
    { alimento_id: 'arroz-cocido', gramos: 150 },
    { alimento_id: 'azucar', gramos: 4 },
    { alimento_id: 'huevo', gramos: 50 },
  ])
  expect(screen.getByRole('status')).toHaveTextContent('Agregaste Huevo duro: 1 unidad.')
  expect(alEnviar).not.toHaveBeenCalled()
})

it('las flechas vuelven del primer resultado al campo', async () => {
  const usuario = montar()
  await usuario.type(campo(), 'arroz{ArrowDown}{ArrowDown}')
  expect(screen.getByRole('button', { name: /Arroz blanco, crudo/ })).toHaveFocus()
  await usuario.keyboard('{ArrowUp}{ArrowUp}')
  expect(campo()).toHaveFocus()
})

it('muestra el estado y qué falta revisar; lo propio dice de quién es', async () => {
  const usuario = montar()
  await usuario.type(campo(), 'arroz')
  expect(screen.getByText('Crudo · sin revisar')).toBeInTheDocument()
  expect(screen.getByText('Cocido · cargado por vos')).toBeInTheDocument()
  await usuario.clear(campo())
  await usuario.type(campo(), 'huevo')
  expect(screen.getByText('Cocido')).toBeInTheDocument()
})

it('lo que no está se puede crear, y al volver entra en la lista', async () => {
  const usuario = montar()
  await usuario.type(campo(), ' quinoto ')
  expect(screen.getByRole('status')).toHaveTextContent('Sin resultados')
  await usuario.click(screen.getByRole('button', { name: 'Crear alimento' }))
  expect(alCrear).toHaveBeenCalledWith('quinoto')
  act(() => lista.agregar(CATALOGO[0]))
  expect(items()).toHaveLength(1)
})

it('la cantidad se escribe con coma; vacía avisa al salir y no deja guardar', async () => {
  const usuario = montar()
  await usuario.type(campo(), 'huevo{Enter}{Enter}')
  const cantidad = screen.getByRole('textbox', { name: 'Cantidad de Huevo duro' })
  await usuario.click(cantidad)
  await usuario.keyboard('2.5')
  await usuario.tab()
  expect(cantidad).toHaveValue('2,5')
  expect(renglones()[0]).toHaveTextContent('125 g · 188 kcal')
  await usuario.clear(cantidad)
  expect(cantidad).not.toBeInvalid()
  await usuario.tab()
  expect(cantidad).toBeInvalid()
  expect(cantidad).toHaveAccessibleDescription(/mayor que cero/)
  expect(items()).toBeNull()
})

it('los botones suman y restan media porción, y en el mínimo conservan el foco', async () => {
  const usuario = montar()
  await usuario.type(campo(), 'huevo{Enter}{Enter}')
  await usuario.click(screen.getByRole('button', { name: 'Más Huevo duro' }))
  expect(items()).toMatchObject([{ cantidad: 1.5, gramos: 75 }])
  const menos = screen.getByRole('button', { name: 'Menos Huevo duro' })
  await usuario.tripleClick(menos)
  expect(items()).toMatchObject([{ cantidad: 0.5, gramos: 25 }])
  expect(menos).toHaveAttribute('aria-disabled', 'true')
  expect(menos).toHaveFocus()
})

it('al quitar, el foco pasa al de al lado y después al buscador', async () => {
  const usuario = montar()
  await usuario.type(campo(), 'huevo{Enter}{Enter}arroz{Enter}{Enter}')
  await usuario.click(screen.getByRole('button', { name: 'Quitar Huevo duro' }))
  expect(renglones()).toHaveLength(1)
  expect(renglones()[0]).toHaveFocus()
  await usuario.click(screen.getByRole('button', { name: /^Quitar Arroz/ }))
  expect(campo()).toHaveFocus()
  expect(items()).toBeNull()
})

it('sin el dato de calorías lo dice, y no muestra 0', async () => {
  const usuario = montar()
  await usuario.type(campo(), 'guiso{Enter}{Enter}')
  expect(renglones()[0]).toHaveTextContent('kcal sin dato')
})

it('ocultar los números deja los gramos', async () => {
  const usuario = montar({ ocultar: true })
  await usuario.type(campo(), 'huevo{Enter}{Enter}')
  expect(renglones()[0]).toHaveTextContent('50 g')
  expect(renglones()[0]).not.toHaveTextContent('kcal')
})

it('un error de carga se muestra como error y se puede reintentar', async () => {
  pedir.mockImplementation(async () =>
    Response.json({ code: 'XX000', message: 'x' }, { status: 400 })
  )
  const usuario = montar({ sembrar: false })
  await usuario.type(campo(), 'arroz')
  expect(await screen.findByText('No pudimos traer los alimentos')).toBeInTheDocument()
  expect(screen.queryByText(/No encontramos/)).not.toBeInTheDocument()
  pedir.mockImplementation(async () => Response.json(CATALOGO))
  await usuario.click(screen.getByRole('button', { name: /intentar/ }))
  await waitFor(() => expect(screen.getByRole('list', { name: 'Resultados' })).toBeInTheDocument())
})

it('sin conexión lo dice, en vez de cargar para siempre', async () => {
  onlineManager.setOnline(false)
  montar({ sembrar: false })
  expect(await screen.findByText('No pudimos traer los alimentos')).toBeInTheDocument()
  expect(pedir).not.toHaveBeenCalled()
})
