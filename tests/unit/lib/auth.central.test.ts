import { beforeEach, describe, expect, it, vi } from 'vitest'

const sesion = vi.hoisted(() => ({
  obtenerSesion: vi.fn(),
  obtenerToken: vi.fn(),
  irAEntrar: vi.fn(),
  salir: vi.fn(),
}))
const authSupabase = vi.hoisted(() => ({ getUser: vi.fn(), signOut: vi.fn() }))
vi.mock('@/lib/sesion-central', () => ({
  alCambiarLaCuenta: vi.fn(),
  sesionCentral: sesion,
  urlDeCuenta: 'https://id.guarnold.com.ar',
}))
vi.mock('@/lib/supabase', () => ({ supabase: { auth: authSupabase } }))

const auth = await import('@/lib/auth')

/** En modo central, `supabase.auth` no funciona: si algo cae ahí, revienta en producción. */
describe('auth, modo central', () => {
  beforeEach(() => {
    Object.values(sesion).forEach((f) => f.mockReset())
    Object.values(authSupabase).forEach((f) => f.mockReset())
  })

  it('«Mi cuenta» es la de Guarnold ID y no hay login propio', async () => {
    expect(auth.modoCentral).toBe(true)
    expect(auth.urlMiCuenta).toBe('https://id.guarnold.com.ar/mi-cuenta')
    expect(auth.loginPropioDisponible).toBe(false)
    await expect(auth.entrarConClave('a@ejemplo.com', 'x')).rejects.toThrow(/id\.guarnold/)
  })

  it('el usuario sale de Guarnold ID', async () => {
    sesion.obtenerSesion.mockResolvedValueOnce({ usuario: { id: 'u1', email: 'a@ejemplo.com' } })
    expect(await auth.usuarioActual()).toEqual({ id: 'u1', email: 'a@ejemplo.com' })
    sesion.obtenerSesion.mockResolvedValueOnce(null)
    expect(await auth.usuarioActual()).toBeNull()
    expect(authSupabase.getUser).not.toHaveBeenCalled()
  })

  it('cerrar en todos lados va por Guarnold ID, y si falla tira', async () => {
    sesion.salir.mockRejectedValue(new Error('red'))
    await expect(auth.salir({ todas: true })).rejects.toThrow('red')
    expect(sesion.salir).toHaveBeenCalledWith({ todas: true })
    expect(authSupabase.signOut).not.toHaveBeenCalled()
  })

  it('ir a entrar pide volver a la página actual', () => {
    window.history.replaceState(null, '', '/comidas?x=1')
    auth.irAEntrar()
    expect(sesion.irAEntrar).toHaveBeenCalledWith(`${window.location.origin}/comidas?x=1`)
    window.history.replaceState(null, '', '/')
  })
})
