import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { conLimites } from '@/components/shell/limites'
import { ShellAntojo } from '@/components/shell/ShellAntojo'
import { SesionContexto } from '@/lib/sesion'

/** jsdom no trae `matchMedia`. `cambiarAncho` avisa como el navegador al girar el teléfono. */
let ancho: number
const oyentes = new Set<() => void>()
const cambiarAncho = (nuevo: number) =>
  act(() => {
    ancho = nuevo
    oyentes.forEach((avisar) => avisar())
  })

beforeEach(() => {
  ancho = 390
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    get matches() {
      const minimo = /min-width: (\d+)px/.exec(consulta)
      return minimo ? ancho >= Number(minimo[1]) : false
    },
    addEventListener: (_: string, avisar: () => void) => oyentes.add(avisar),
    removeEventListener: (_: string, avisar: () => void) => oyentes.delete(avisar),
  }))
})
afterEach(() => {
  oyentes.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function PantallaRota(): never {
  throw new Error('rota')
}

function montar(ruta = '/', cerrar = vi.fn().mockResolvedValue(undefined)) {
  const router = createMemoryRouter(
    [
      {
        element: <ShellAntojo />,
        children: conLimites([
          { path: '/', element: <input aria-label="Nota" /> },
          { path: '/comidas', element: <p>las comidas</p> },
          { path: '/semana', element: <p>la semana</p> },
          { path: '/eventos/*', element: <p>un evento</p> },
          { path: '/ajustes', element: <PantallaRota /> },
          { path: '/sin-bajar', lazy: () => Promise.reject(new TypeError('Failed to fetch')) },
        ]),
      },
    ],
    { initialEntries: [ruta] }
  )
  render(
    <SesionContexto.Provider
      value={{
        usuario: { id: 'u1', email: 'ana@ejemplo.com' },
        cargando: false,
        error: null,
        reintentar: vi.fn(),
        cerrar,
      }}
    >
      <RouterProvider router={router} />
    </SesionContexto.Provider>
  )
  return cerrar
}

describe('ShellAntojo', () => {
  it.each(['/semana', '/eventos/nuevo', '/eventos/e1/editar'])('en %s marca Semana', (ruta) => {
    montar(ruta)
    const barra = screen.getByRole('navigation')
    expect(within(barra).getByRole('link', { current: 'page' })).toHaveTextContent('Semana')
  })

  it('muestra los destinos en orden y marca el actual: en el teléfono, Ajustes va en «Más»', async () => {
    montar('/comidas')
    const barra = within(screen.getByRole('navigation'))
    expect(barra.getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual([
      '/',
      '/semana',
      '/comidas',
      '/compras',
    ])
    expect(screen.getByRole('link', { name: 'Comidas' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Hoy' })).not.toHaveAttribute('aria-current')
    await userEvent.click(screen.getByRole('button', { name: 'Más' }))
    expect(await screen.findByRole('link', { name: 'Ajustes' })).toHaveAttribute('href', '/ajustes')
  })

  it('lo que se escribe no se pierde al girar el teléfono', async () => {
    montar()
    await userEvent.type(screen.getByLabelText('Nota'), 'a medias')
    cambiarAncho(844)
    expect(screen.getByLabelText('Nota')).toHaveValue('a medias')
    expect(screen.getByRole('main')).toContainElement(screen.getByLabelText('Nota'))
  })

  it('una pantalla rota deja la navegación, y al ir a otra se sale del error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    montar('/ajustes')
    expect(screen.getByRole('alert')).toHaveTextContent('Algo se rompió en esta pantalla')
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeVisible()
    await userEvent.click(screen.getByRole('link', { name: 'Comidas' }))
    expect(await screen.findByText('las comidas')).toBeVisible()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('una pantalla que no se pudo descargar también deja la navegación', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    montar('/sin-bajar')
    expect(await screen.findByText('Esta pantalla no se pudo cargar')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Comidas' })).toBeVisible()
  })

  it('si no se pudo cerrar la sesión, lo avisa', async () => {
    const cerrar = montar('/', vi.fn().mockRejectedValue(new Error('red')))
    await userEvent.click(screen.getByRole('button', { name: 'Más' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }))
    expect(cerrar).toHaveBeenCalledTimes(1)
    expect(await screen.findByText(/sigue abierta/)).toBeInTheDocument()
  })
})
