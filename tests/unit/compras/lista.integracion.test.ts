// @vitest-environment node
import { createClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { armar, causaDelFallo, subirCambio, traerLista } from '@/datos/lista/base'
import { nuevoId } from '@/datos/escritura'
import { diaDeHoy } from '@/lib/dia'
import type { Cuenta } from '../../e2e/apoyo/cuentas'
import { crearItem } from './_server'

/** Los pedidos de la lista contra la base local compartida, con una cuenta inventada que se borra al terminar. */
const { conexion } = vi.hoisted(() => ({ conexion: { cliente: null as unknown } }))
vi.mock('@/lib/auth', () => ({ usuarioActual: vi.fn() }))
vi.mock('@/lib/supabase', () => ({
  supabase: new Proxy(
    {},
    {
      get(_vacio, nombre) {
        const cliente = conexion.cliente as Record<string | symbol, unknown>
        const valor = cliente[nombre]
        return typeof valor === 'function' ? valor.bind(cliente) : valor
      },
    }
  ),
}))

describe.skipIf(process.env.INTEGRACION !== '1')('la lista contra la base local', () => {
  let cuenta: Cuenta
  const HOY = diaDeHoy()
  const pan = nuevoId()
  const agregar = (id: string) => ({
    tipo: 'agregar' as const,
    item: id,
    fila: crearItem(id, { origen: 'mano', nombre: 'Pan', gramos: null, cantidad: '2' }),
  })
  const fila = async (id: string) => (await traerLista()).items.find((i) => i.id === id)

  beforeAll(async () => {
    const { crearCuenta } = await import('../../e2e/apoyo/cuentas')
    const { leerEntorno } = await import('../../e2e/apoyo/entorno')
    const { URL_LOCAL, ANON } = await leerEntorno()
    cuenta = await crearCuenta()
    const cliente = createClient(URL_LOCAL, ANON, {
      db: { schema: 'antojo' },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    conexion.cliente = cliente
    const { email, clave } = cuenta
    expect((await cliente.auth.signInWithPassword({ email, password: clave })).error).toBeNull()
    const { consentimientoEnLaBase } = await import('@/datos/consentimiento')
    await consentimientoEnLaBase.aceptar()
  })
  afterAll(async () => {
    const { borrarCuenta } = await import('../../e2e/apoyo/cuentas')
    if (cuenta) await borrarCuenta(cuenta)
  })

  it('cada cambio se puede mandar dos veces', async () => {
    expect(await traerLista()).toEqual({ lista: null, items: [] })
    for (let vez = 0; vez < 2; vez++) await subirCambio(cuenta.id, agregar(pan))
    expect((await traerLista()).items).toHaveLength(1)
    const en = '2026-03-10T10:00:00.000Z'
    for (let vez = 0; vez < 2; vez++) {
      await subirCambio(cuenta.id, { tipo: 'tachar', item: pan, en, gramos: null })
    }
    expect(Date.parse((await fila(pan))!.tachado_en!)).toBe(Date.parse(en))
    await subirCambio(cuenta.id, { tipo: 'destachar', item: pan })
    await subirCambio(cuenta.id, { tipo: 'corregir', item: pan, cantidad: '3' })
    expect(await fila(pan)).toMatchObject({ tachado_en: null, cantidad: '3' })
    for (let vez = 0; vez < 2; vez++) await subirCambio(cuenta.id, { tipo: 'borrar', item: pan })
    await subirCambio(cuenta.id, { tipo: 'corregir', item: pan, cantidad: '4' })
    expect((await traerLista()).items).toEqual([])
  })

  it('lo que la base no acepta es un rechazo; la sesión de otra cuenta, no', async () => {
    const larga = { tipo: 'corregir' as const, item: pan, cantidad: 'x'.repeat(61) }
    await subirCambio(cuenta.id, agregar(pan))
    const rechazado = await subirCambio(cuenta.id, larga).catch((e: unknown) => e)
    expect(causaDelFallo(rechazado)).toBe('rechazo')
    const ajeno = await subirCambio(nuevoId(), agregar(nuevoId())).catch((e: unknown) => e)
    expect(causaDelFallo(ajeno)).toBe('sesion')
  })

  it('armarla cuenta las comidas a ojo y conserva lo agregado', async () => {
    const cliente = conexion.cliente as ReturnType<typeof createClient>
    const a_ojo = { dia: HOY, momento: 'cena', nombre: 'Sopa', tamano: 'normal' }
    const { error } = await cliente.from('plan').insert(a_ojo as never)
    expect(error).toBeNull()
    expect(await armar({ desde: HOY, hasta: HOY, nueva: false })).toBe(1)
    const { lista, items } = await traerLista()
    expect(lista).toMatchObject({ desde: HOY, hasta: HOY })
    expect(items.map((i) => i.id)).toEqual([pan])
  })
})
