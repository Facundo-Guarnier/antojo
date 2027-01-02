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
  localStorage.clear()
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

describe('ProveedorSesion y la lista guardada en el dispositivo', () => {
  const COPIA = 'antojo:lista:ana:copia'
  const CAMBIO = 'antojo:lista:ana:cambio:000000000000001-x'
  const TACHAR = JSON.stringify({ tipo: 'destachar', item: 'a' })
  const guardadas = () => Object.keys(localStorage).filter((c) => c.startsWith('antojo:lista'))
  const conCopia = async () => (await import('@/lib/almacen-local')).cuentaConCopia()

  it('al entrar borra la de otra cuenta y deja la propia', async () => {
    localStorage.setItem(COPIA, '{}')
    localStorage.setItem('antojo:lista:beto:copia', '{}')
    await entrarComoAna()
    expect(guardadas()).toEqual([COPIA])
  })

  it('si la sesión venció no se ofrece, y vuelve al entrar la misma cuenta', async () => {
    localStorage.setItem(COPIA, '{}')
    const { consultarLaBase } = await entrarComoAna()
    cuentaDeLaCookie = null
    await consultarLaBase()
    await screen.findByText('nadie')
    expect(await conCopia()).toBeNull()
    cuentaDeLaCookie = 'ana'
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    await screen.findByText('ana')
    expect(await conCopia()).toBe('ana')
  })

  it('cerrar sesión la borra', async () => {
    localStorage.setItem(COPIA, '{}')
    await entrarComoAna()
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    await waitFor(() => expect(ir).toHaveBeenCalled())
    expect(guardadas()).toEqual([])
  })

  it('cerrada en otra pestaña: recarga en vez de seguir con el pase en memoria', async () => {
    await entrarComoAna()
    localStorage.setItem('antojo:cierre', 'otro')
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: 'antojo:cierre' })))
    expect(recargar).toHaveBeenCalledTimes(1)
    expect(screen.getByText('nadie')).toBeVisible()
    // Una pestaña congelada no recibe ese aviso: lo mira al volver.
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(recargar).toHaveBeenCalledTimes(2)
  })

  it('con cambios sin subir avisa antes, y se puede seguir acá', async () => {
    localStorage.setItem(CAMBIO, TACHAR)
    await entrarComoAna()
    // La base no contesta: lo pendiente no sube.
    const conBase = globalThis.fetch
    vi.stubGlobal('fetch', async (url: string, opciones?: RequestInit) => {
      if (String(url).includes('/rest/')) throw new TypeError('Failed to fetch')
      return conBase(url, opciones)
    })
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    const espera = { timeout: 10_000 }
    const aviso = await screen.findByRole('alertdialog', { name: /un cambio/ }, espera)
    expect(aviso).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Seguir acá' }))
    expect(ir).not.toHaveBeenCalled()
    expect(guardadas()).toContain(CAMBIO)

    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar igual' }, espera))
    await waitFor(() => expect(ir).toHaveBeenCalled())
    expect(guardadas()).toEqual([])
  })
})
