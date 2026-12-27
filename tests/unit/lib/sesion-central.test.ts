import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const conHost = async (hostname: string, urlCuenta?: string) => {
  vi.resetModules()
  vi.stubEnv('VITE_CUENTA_URL', urlCuenta)
  vi.stubGlobal('location', { hostname })
  return import('@/lib/sesion-central')
}

describe('el pase para la base', () => {
  const T0 = 1_800_000_000_000
  let cuenta: string | null

  /** Con el cliente real de Guarnold ID. Cada `renovar` es un pase vencido. */
  async function abrirComo(primera: string) {
    cuenta = primera
    const reloj = vi.spyOn(Date, 'now').mockReturnValue(T0)
    const fetch = async () =>
      cuenta
        ? Response.json({
            sesion: {
              accessToken: `pase-de-${cuenta}`,
              expiraEn: Date.now() / 1000 + 600,
              aal: 'aal1',
              usuario: { id: cuenta, email: `${cuenta}@ejemplo.com` },
            },
          })
        : new Response('{}', { status: 401 })
    vi.stubGlobal('fetch', fetch)
    const { sesionCentral, alCambiarLaCuenta } = await conHost('localhost', 'http://localhost:5170')
    const avisar = vi.fn()
    alCambiarLaCuenta(avisar)
    const entraCon = (nueva: string | null) => {
      cuenta = nueva
      reloj.mockReturnValue(Date.now() + 600_000)
    }
    return { sesion: sesionCentral!, avisar, entraCon }
  }
  afterEach(() => vi.restoreAllMocks())

  it('si la renovación trae otra cuenta, el pedido en curso no sale con su pase', async () => {
    const { sesion, avisar, entraCon } = await abrirComo('ana')
    expect(await sesion.obtenerToken()).toBe('pase-de-ana')
    entraCon('beto')
    await expect(sesion.obtenerToken()).rejects.toThrow('La sesión cambió de cuenta.')
    expect(avisar).toHaveBeenCalledTimes(1)
    // Tampoco los que siguen, hasta recargar la página.
    await expect(sesion.obtenerToken()).rejects.toThrow()
    expect((await sesion.obtenerSesion())?.usuario.id).toBe('beto')
  })

  it('tampoco si en el medio la sesión se cerró; la misma cuenta sigue', async () => {
    const { sesion, entraCon } = await abrirComo('ana')
    await sesion.obtenerToken()
    entraCon(null)
    expect(await sesion.obtenerToken()).toBeNull()
    entraCon('ana')
    expect(await sesion.obtenerToken()).toBe('pase-de-ana')
    entraCon('beto')
    await expect(sesion.obtenerToken()).rejects.toThrow()
  })
})

describe('modo central según el dominio', () => {
  it('en guarnold.com.ar usa Guarnold ID', async () => {
    expect((await conHost('antojo.guarnold.com.ar')).urlDeCuenta).toBe('https://id.guarnold.com.ar')
  })

  it.each(['localhost', 'antojo.netlify.app', 'guarnold.com.ar.evil.com', 'evilguarnold.com.ar'])(
    'en %s no',
    async (host) => {
      expect((await conHost(host)).sesionCentral).toBeNull()
    }
  )

  it('`VITE_CUENTA_URL` sirve para probarlo en local', async () => {
    expect((await conHost('localhost', 'http://localhost:5170/')).urlDeCuenta).toBe(
      'http://localhost:5170'
    )
  })
})
