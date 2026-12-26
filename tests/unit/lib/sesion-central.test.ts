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
