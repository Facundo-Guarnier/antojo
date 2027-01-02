import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Puertas } from '@/components/sesion/Puertas'
import { errorPropio } from '@/datos/cliente'
import { ProveedorTema } from '@/lib/proveedor-tema'
import { SesionContexto, type Sesion } from '@/lib/sesion'

const { rpc, preferencias } = vi.hoisted(() => ({ rpc: vi.fn(), preferencias: vi.fn() }))
vi.mock('@/lib/supabase', () => ({
  supabase: { rpc, from: () => ({ select: () => ({ limit: preferencias }) }) },
}))

const consentimiento = { leer: vi.fn(), aceptar: vi.fn() }
const SESION: Sesion = {
  usuario: { id: 'u1', email: 'ana@ejemplo.com' },
  cargando: false,
  error: null,
  reintentar: vi.fn(),
  cerrar: vi.fn(),
}

function montar(cambios: Partial<Sesion> = {}) {
  const consultas = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <ProveedorTema persistir={false}>
      <QueryClientProvider client={consultas}>
        <SesionContexto.Provider value={{ ...SESION, ...cambios }}>
          <MemoryRouter>
            <Routes>
              <Route path="/entrar" element={<p>formulario</p>} />
              <Route
                path="/"
                element={
                  <Puertas consentimiento={consentimiento}>
                    <p>la app</p>
                  </Puertas>
                }
              />
            </Routes>
          </MemoryRouter>
        </SesionContexto.Provider>
      </QueryClientProvider>
    </ProveedorTema>
  )
  return consultas
}

const titulo = (name: string) => screen.findByRole('heading', { level: 1, name })

beforeEach(() => {
  localStorage.clear()
  rpc.mockReset().mockResolvedValue({ data: true, error: null })
  preferencias.mockReset().mockResolvedValue({ data: [], error: null })
  consentimiento.leer.mockReset().mockResolvedValue(true)
  consentimiento.aceptar.mockReset().mockResolvedValue(undefined)
})

describe('Puertas', () => {
  it('sin sesión va a entrar, y no pregunta nada más', () => {
    montar({ usuario: null })
    expect(screen.getByText('formulario')).toBeVisible()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('no poder verificar la sesión no es no tenerla', () => {
    montar({ usuario: null, error: new Error('503') })
    expect(screen.getByText('No se pudo verificar tu sesión')).toBeVisible()
  })

  it('sin acceso lo dice, con la cuenta usada, y no llega al consentimiento', async () => {
    rpc.mockResolvedValue({ data: false, error: null })
    montar()
    expect(await titulo('Sin acceso')).toBeVisible()
    expect(screen.getByText('ana@ejemplo.com')).toBeVisible()
    expect(rpc).toHaveBeenCalledWith('tengo_acceso')
    expect(consentimiento.leer).not.toHaveBeenCalled()
  })

  it('no poder verificar el acceso no es no tenerlo', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'caído' } })
    montar()
    expect(await screen.findByText('No se pudo verificar tu acceso')).toBeVisible()
    expect(screen.queryByText('la app')).toBeNull()
  })

  it('sin consentimiento lo pide, y recién al guardarlo se entra', async () => {
    consentimiento.leer.mockResolvedValue(false)
    montar()
    await titulo('Antes de empezar')
    expect(screen.queryByText('la app')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /consentimiento/ }))
    expect(await screen.findByText('la app')).toBeVisible()
  })

  it('quien ya tenía datos puede llevárselos o borrarlos sin dar el consentimiento', async () => {
    consentimiento.leer.mockResolvedValue(false)
    preferencias.mockResolvedValue({ data: [{ dueno: 'u1' }], error: null })
    montar()
    expect(
      await screen.findByRole('button', { name: 'Exportar mis datos' }, { timeout: 15_000 })
    ).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Borrar todo' }))
    await userEvent.type(await screen.findByRole('textbox'), 'BORRAR{Enter}')
    expect(await screen.findByText('Tus datos se borraron.')).toBeInTheDocument()
    expect(rpc).toHaveBeenCalledWith('borrar_mis_datos')
    expect(screen.queryByRole('button', { name: 'Exportar mis datos' })).toBeNull()
    expect(consentimiento.aceptar).not.toHaveBeenCalled()
  })

  it('si no se pudo saber si tiene datos, se los ofrece igual; a quien recién llega, no', async () => {
    consentimiento.leer.mockResolvedValue(false)
    montar()
    await titulo('Antes de empezar')
    await vi.waitFor(() => expect(preferencias).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.queryByRole('button', { name: 'Borrar todo' })).toBeNull()
    cleanup()
    preferencias.mockResolvedValue({ data: null, error: { message: 'caído' } })
    montar()
    expect(await screen.findByRole('button', { name: 'Borrar todo' })).toBeVisible()
  })

  it('si no se pudo guardar el consentimiento, no se entra', async () => {
    consentimiento.leer.mockResolvedValue(false)
    consentimiento.aceptar.mockRejectedValue(new Error('red'))
    montar()
    await titulo('Antes de empezar')
    await userEvent.click(screen.getByRole('button', { name: /consentimiento/ }))
    expect(await screen.findByText(/No se pudo guardar/)).toBeVisible()
    expect(screen.queryByText('la app')).toBeNull()
  })

  it('si el texto quedó viejo ofrece recargar, porque reintentar daría lo mismo', async () => {
    consentimiento.leer.mockResolvedValue(false)
    consentimiento.aceptar.mockRejectedValue(errorPropio('version_desactualizada'))
    montar()
    await titulo('Antes de empezar')
    await userEvent.click(screen.getByRole('button', { name: /consentimiento/ }))
    expect(await screen.findByText(/Este texto cambió/)).toBeVisible()
    expect(screen.getByRole('button', { name: /Recargar/ })).toBeVisible()
    expect(screen.queryByRole('button', { name: /consentimiento/ })).toBeNull()
  })

  it('no poder leer el consentimiento es un error, no volver a pedirlo', async () => {
    consentimiento.leer.mockRejectedValue(new Error('red'))
    montar()
    expect(await screen.findByText('No se pudo verificar tu consentimiento')).toBeVisible()
  })

  it('si falla al volver a preguntar, no cierra lo que se está usando', async () => {
    const consultas = montar()
    await screen.findByText('la app')
    rpc.mockResolvedValue({ data: null, error: { message: 'caído' } })
    await act(async () => {
      await consultas.refetchQueries({ queryKey: ['acceso'] })
      await new Promise((seguir) => setTimeout(seguir))
    })
    expect(rpc).toHaveBeenCalledTimes(2)
    expect(screen.getByText('la app')).toBeVisible()
  })
})

describe('Puertas, sin conexión', () => {
  const COPIA = 'antojo:lista:u1:copia'
  const sinRed = new TypeError('Failed to fetch')
  const fila = {
    id: 'a',
    origen: 'plan',
    nombre: 'Tomate',
    rubro: 'verduleria',
    gramos: 300,
    unidades: null,
    unidad: null,
    cocido: false,
    cantidad: null,
    tachado_en: null,
    tachado_gramos: null,
    quitado: false,
    created_at: '2026-03-09T12:00:00Z',
  }
  beforeEach(() => {
    localStorage.setItem(COPIA, JSON.stringify({ lista: null, items: [fila], aOjo: null }))
  })
  const lista = () => screen.findByRole('checkbox', { name: /Tomate/ }, { timeout: 10_000 })

  it('si no se pudo preguntar por la sesión y hay una lista guardada, la muestra', async () => {
    montar({ usuario: null, error: sinRed })
    expect(await lista()).toBeVisible()
  })

  it('también si lo que falla es el acceso o el consentimiento', async () => {
    rpc.mockRejectedValue(sinRed)
    montar()
    expect(await lista()).toBeVisible()
    cleanup()
    rpc.mockResolvedValue({ data: true, error: null })
    consentimiento.leer.mockRejectedValue(sinRed)
    montar()
    expect(await lista()).toBeVisible()
  })

  it('sin copia guardada dice que no hay conexión', async () => {
    localStorage.clear()
    montar({ usuario: null, error: sinRed })
    expect(await screen.findByText('No se pudo verificar tu sesión')).toBeVisible()
  })

  it('si el server contestó, no la muestra: ni con un 503, ni sin sesión, ni sin acceso', async () => {
    montar({ usuario: null, error: Object.assign(new Error('caído'), { status: 503 }) })
    expect(screen.getByText('No se pudo verificar tu sesión')).toBeVisible()
    cleanup()
    montar({ usuario: null })
    expect(screen.getByText('formulario')).toBeVisible()
    cleanup()
    rpc.mockResolvedValue({ data: false, error: null })
    montar()
    expect(await titulo('Sin acceso')).toBeVisible()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('la de otra cuenta no se muestra', async () => {
    rpc.mockRejectedValue(sinRed)
    montar({ usuario: { id: 'u2', email: 'beto@ejemplo.com' } })
    expect(await screen.findByText('No se pudo verificar tu acceso')).toBeVisible()
  })

  it('sin consentimiento, la copia se borra', async () => {
    consentimiento.leer.mockResolvedValue(false)
    montar()
    await titulo('Antes de empezar')
    expect(localStorage.getItem(COPIA)).toBeNull()
  })

  it('al volver la red entra sola; si la estaban usando, espera a que lo pidan', async () => {
    consentimiento.leer.mockRejectedValue(sinRed)
    montar()
    await lista()
    consentimiento.leer.mockResolvedValue(true)
    act(() => void window.dispatchEvent(new Event('online')))
    expect(await screen.findByText('la app')).toBeVisible()
    cleanup()

    localStorage.setItem(COPIA, JSON.stringify({ lista: null, items: [fila], aOjo: null }))
    consentimiento.leer.mockRejectedValue(sinRed)
    montar()
    await userEvent.click(await lista())
    consentimiento.leer.mockResolvedValue(true)
    act(() => void window.dispatchEvent(new Event('online')))
    expect(await screen.findByRole('button', { name: 'Abrir Antojo' })).toBeVisible()
    expect(screen.queryByText('la app')).toBeNull()
  })
})
