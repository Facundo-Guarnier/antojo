import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const authSupabase = vi.hoisted(() => ({
  getUser: vi.fn(),
  signOut: vi.fn(),
  signInWithPassword: vi.fn(),
}))
vi.mock('@/lib/sesion-central', () => ({
  alCambiarLaCuenta: vi.fn(),
  sesionCentral: null,
  urlDeCuenta: null,
}))
vi.mock('@/lib/supabase', () => ({ supabase: { auth: authSupabase } }))

const conHost = async (hostname: string) => {
  vi.resetModules()
  vi.stubGlobal('location', { hostname, origin: `http://${hostname}`, assign: vi.fn() })
  return import('@/lib/auth')
}

describe('auth, modo propio', () => {
  beforeEach(() => Object.values(authSupabase).forEach((f) => f.mockReset()))
  afterEach(() => vi.unstubAllGlobals())

  it('solo se ofrece en local', async () => {
    expect((await conHost('localhost')).loginPropioDisponible).toBe(true)
    const publicado = await conHost('antojo.netlify.app')
    expect(publicado.loginPropioDisponible).toBe(false)
    await expect(publicado.entrarConClave('a@ejemplo.com', 'x')).rejects.toThrow()
    expect(authSupabase.signInWithPassword).not.toHaveBeenCalled()
  })

  it('una cuenta con dos pasos no entra: cierra esa sesión y lo dice', async () => {
    const auth = await conHost('localhost')
    const user = { id: 'u1', factors: [{ status: 'verified' }] }
    authSupabase.signInWithPassword.mockResolvedValue({ data: { user }, error: null })
    authSupabase.signOut.mockResolvedValue({ error: null })
    await expect(auth.entrarConClave('a@ejemplo.com', 'x')).rejects.toThrow(/dos pasos/)
    expect(authSupabase.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('una cuenta sin dos pasos queda con la sesión abierta', async () => {
    const auth = await conHost('localhost')
    authSupabase.signInWithPassword.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null })
    await auth.entrarConClave('a@ejemplo.com', 'x')
    expect(authSupabase.signOut).not.toHaveBeenCalled()
  })

  it('si «cerrar todas» falla, tira', async () => {
    const auth = await conHost('localhost')
    authSupabase.signOut.mockResolvedValue({ error: new Error('red') })
    await expect(auth.salir({ todas: true })).rejects.toThrow('red')
    expect(authSupabase.signOut).toHaveBeenCalledWith({ scope: 'global' })
  })

  // `getUser` no tira: devuelve `{ user: null, error }` tanto sin sesión como con la red caída.
  it.each([400, 403])('un %i es «sin sesión»', async (status) => {
    const auth = await conHost('localhost')
    const error = Object.assign(new Error('auth'), { status })
    authSupabase.getUser.mockResolvedValue({ data: { user: null }, error })
    expect(await auth.usuarioActual()).toBeNull()
  })

  it.each([0, 429, 503])('un %i no es «sin sesión»: tira', async (status) => {
    const auth = await conHost('localhost')
    const error = Object.assign(new Error('auth'), { status })
    authSupabase.getUser.mockResolvedValue({ data: { user: null }, error })
    await expect(auth.usuarioActual()).rejects.toBe(error)
  })
})
