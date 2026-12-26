import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

beforeEach(() => vi.resetModules())
afterEach(() => vi.unstubAllEnvs())

const montar = async () => {
  const { default: App } = await import('@/App')
  // Después de `resetModules`, el contexto tiene que ser el mismo que usa la app.
  const { ProveedorTema } = await import('@/lib/proveedor-tema')
  render(
    <ProveedorTema>
      <App />
    </ProveedorTema>
  )
}

// La pantalla se importa recién al entrar: con la máquina cargada tarda más que el segundo que espera `findBy`.
it('sin sesión, en local, lleva al formulario de entrada', { timeout: 30_000 }, async () => {
  await montar()
  const titulo = { level: 1, name: 'Entrar' }
  expect(await screen.findByRole('heading', titulo, { timeout: 15_000 })).toBeVisible()
  await waitFor(() => expect(window.location.pathname).toBe('/entrar'))
  expect(screen.getByRole('button', { name: /tema/i })).toBeVisible()
})

it('sin las variables de Supabase dice cuáles faltan, y no se rompe', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', '')
  await montar()
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Falta configurar la app' })
  ).toBeVisible()
  expect(screen.getByText('VITE_SUPABASE_URL')).toBeVisible()
  expect(screen.queryByText('VITE_SUPABASE_PUBLISHABLE_KEY')).toBeNull()
})
