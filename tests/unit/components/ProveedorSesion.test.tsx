import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSesion } from '@/lib/sesion'

const T0 = 1_800_000_000_000
const recargar = vi.fn()
const ir = vi.fn()
let cuentaDeLaCookie: string | null
let salidaFalla: boolean

/** Con el cliente real de Guarnold ID y `fetch` simulado: el cambio de cuenta llega por una renovación del pase. */
beforeEach(() => {
  vi.resetModules()
  recargar.mockReset()
  ir.mockReset()
  cuentaDeLaCookie = 'ana'
  salidaFalla = false
  vi.spyOn(Date, 'now').mockReturnValue(T0)
  vi.stubEnv('VITE_CUENTA_URL', 'http://localhost:5170')
  vi.stubGlobal('location', {
    hostname: 'localhost',
    origin: 'http://localhost',
    href: 'http://localhost/comidas',
    reload: recargar,
    assign: ir,
  })
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('/salir')) return new Response('{}', { status: salidaFalla ? 503 : 200 })
    if (!cuentaDeLaCookie) return new Response('{}', { status: 401 })
    return Response.json({
      sesion: {
        accessToken: `pase-de-${cuentaDeLaCookie}`,
        expiraEn: Date.now() / 1000 + 600,
        aal: 'aal1',
        usuario: { id: cuentaDeLaCookie, email: `${cuentaDeLaCookie}@ejemplo.com` },
      },
    })
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const CLAVE = ['registros']

async function entrarComoAna() {
  const { sesionCentral } = await import('@/lib/sesion-central')
  const { ProveedorSesion } = await import('@/components/sesion/ProveedorSesion')
  const contexto = await import('@/lib/sesion')
  const fallo = vi.fn()
  function Cuenta() {
    const { usuario, cerrar } = (contexto.useSesion as typeof useSesion)()
    return (
      <>
        <p>{usuario?.id ?? 'nadie'}</p>
        <button onClick={() => void cerrar().catch(fallo)}>Cerrar</button>
      </>
    )
  }
  const consultas = new QueryClient()
  render(
    <QueryClientProvider client={consultas}>
      <ProveedorSesion>
        <Cuenta />
      </ProveedorSesion>
    </QueryClientProvider>
  )
  await screen.findByText('ana')
  consultas.setQueryData(CLAVE, [{ nombre: 'Tostadas' }])
  /** Lo que hace supabase-js antes de cada consulta, con el pase ya vencido. */
  const consultarLaBase = () =>
    act(async () => {
      vi.mocked(Date.now).mockReturnValue(T0 + 600_000)
      await sesionCentral!.obtenerToken().catch(() => {})
    })
  return { consultas, consultarLaBase, fallo }
}

// Se mira que los datos no estén, y no que se vuelvan a pedir: invalidarlos los dejaría en memoria.
describe('ProveedorSesion y la caché', () => {
  it('entró otra cuenta: la vacía y recarga', async () => {
    const { consultas, consultarLaBase } = await entrarComoAna()
    cuentaDeLaCookie = 'beto'
    await consultarLaBase()
    await waitFor(() => expect(recargar).toHaveBeenCalled())
    expect(consultas.getQueryData(CLAVE)).toBeUndefined()
  })

  it('la sesión se cerró en otra app: la vacía y queda sin usuario', async () => {
    const { consultas, consultarLaBase } = await entrarComoAna()
    cuentaDeLaCookie = null
    await consultarLaBase()
    expect(await screen.findByText('nadie')).toBeVisible()
    expect(consultas.getQueryData(CLAVE)).toBeUndefined()
  })

  it('cerrada en otra app y abierta con otra cuenta: también recarga', async () => {
    const { consultarLaBase } = await entrarComoAna()
    cuentaDeLaCookie = null
    await consultarLaBase()
    await screen.findByText('nadie')
    expect(recargar).not.toHaveBeenCalled()
    cuentaDeLaCookie = 'beto'
    // Volver a la pestaña pregunta de nuevo.
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    await waitFor(() => expect(recargar).toHaveBeenCalled())
    expect(screen.queryByText('beto')).toBeNull()
  })

  it('la misma cuenta al renovar: no la toca', async () => {
    const { consultas, consultarLaBase } = await entrarComoAna()
    await consultarLaBase()
    expect(consultas.getQueryData(CLAVE)).toBeDefined()
    expect(recargar).not.toHaveBeenCalled()
  })

  it('cerrar sesión: la vacía y va a entrar, para volver al inicio', async () => {
    const { consultas } = await entrarComoAna()
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    await waitFor(() =>
      expect(ir).toHaveBeenCalledWith(
        `http://localhost:5170/entrar?volver=${encodeURIComponent('http://localhost/')}`
      )
    )
    expect(consultas.getQueryData(CLAVE)).toBeUndefined()
  })

  it('si no se pudo cerrar, tira y no va a ningún lado', async () => {
    const { consultas, fallo } = await entrarComoAna()
    salidaFalla = true
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    await waitFor(() => expect(fallo).toHaveBeenCalled())
    expect(ir).not.toHaveBeenCalled()
    expect(consultas.getQueryData(CLAVE)).toBeDefined()
  })
})
