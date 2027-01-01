// @vitest-environment node
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { traerAlimentos, traerAlimentosArchivados } from '@/datos/alimentos'
import { consentimientoEnLaBase } from '@/datos/consentimiento'
import { nuevoId } from '@/datos/escritura'
import {
  borrarClaveIA,
  borrarModeloIA,
  elegirModeloIA,
  guardarClaveIA,
  guardarModeloIA,
  interpretarComida,
  probarModeloIA,
  traerClavesIA,
  traerModelosIA,
} from '@/datos/ia'
import { borrarMisDatos, exportarMisDatos } from '@/datos/mis-datos'
import {
  anota,
  CLAVE_DE_MENTIRA,
  llamarFunction,
  MODELO,
  numerosDe,
  proveedorQueAnda,
  simularProveedor,
} from '../apoyo/functions-de-ia'
import type { Cuenta } from '../e2e/apoyo/cuentas'

/**
 * `src/datos/ia.ts` contra las edge functions de verdad y la base local, con dos cuentas nuevas que se borran al terminar.
 * Lo único de mentira es el proveedor de IA.
 *
 *   npm run test:integracion
 */
const ACTIVO = process.env.INTEGRACION === '1'

const { conexion } = vi.hoisted(() => ({ conexion: { cliente: null as unknown } }))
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

describe.skipIf(!ACTIVO)('carga por texto con IA contra la base', { timeout: 60_000 }, () => {
  type Cliente = SupabaseClient<any, 'antojo'> // eslint-disable-line @typescript-eslint/no-explicit-any
  let apoyo: typeof import('../e2e/apoyo/cuentas')
  let ana: Cuenta
  let beto: Cuenta
  let deAna: Cliente
  let deBeto: Cliente

  beforeAll(async () => {
    apoyo = await import('../e2e/apoyo/cuentas')
    const { leerEntorno } = await import('../e2e/apoyo/entorno')
    const { URL_LOCAL, ANON } = await leerEntorno()
    const deVerdad = globalThis.fetch
    const entrar = async ({ email, clave }: Cuenta) => {
      const c: Cliente = createClient(URL_LOCAL, ANON, {
        db: { schema: 'antojo' },
        auth: { persistSession: false, autoRefreshToken: false },
        global: {
          fetch: (entrada, init) => {
            const pedido = new Request(entrada, init)
            return pedido.url.includes('/functions/v1/')
              ? llamarFunction(pedido, { url: URL_LOCAL, claveAnonima: ANON })
              : deVerdad(entrada, init)
          },
        },
      })
      expect((await c.auth.signInWithPassword({ email, password: clave })).error).toBeNull()
      return c
    }
    ana = await apoyo.crearCuenta()
    beto = await apoyo.crearCuenta()
    deAna = await entrar(ana)
    deBeto = await entrar(beto)
    conexion.cliente = deAna
  }, 60_000)

  afterAll(async () => {
    for (const cuenta of [ana, beto]) if (cuenta) await apoyo.borrarCuenta(cuenta)
  }, 60_000)

  it('con el consentimiento anterior no se guarda ni se manda nada', async () => {
    const pedidos = simularProveedor(proveedorQueAnda)
    apoyo.sql(
      `INSERT INTO antojo.preferencias (dueno, consentimiento_version) VALUES ('${ana.id}', 1);`
    )
    expect(await consentimientoEnLaBase.leer()).toBe(false)
    await expect(
      guardarClaveIA({ proveedor: 'claude', clave: CLAVE_DE_MENTIRA })
    ).rejects.toMatchObject({ code: 'SIN_CONSENTIMIENTO', status: 403 })
    await expect(interpretarComida('dos huevos')).rejects.toMatchObject({
      code: 'SIN_CONSENTIMIENTO',
    })
    await consentimientoEnLaBase.aceptar()
    expect(await consentimientoEnLaBase.leer()).toBe(true)
    expect(pedidos).toEqual([])
  })

  it('claves: se guardan cifradas, se reemplazan y se borran', async () => {
    expect(
      await guardarClaveIA({ proveedor: 'claude', clave: `${CLAVE_DE_MENTIRA}-0000` })
    ).toEqual({ proveedor: 'claude', pista: '0000' })
    await guardarClaveIA({ proveedor: 'claude', clave: CLAVE_DE_MENTIRA })
    await guardarClaveIA({ proveedor: 'grok', clave: CLAVE_DE_MENTIRA })
    expect(await traerClavesIA()).toEqual([
      { proveedor: 'claude', pista: 'wxyz', updated_at: expect.any(String) },
      { proveedor: 'grok', pista: 'wxyz', updated_at: expect.any(String) },
    ])
    const { data } = await deAna.from('claves_ia').select('*')
    expect(JSON.stringify(data)).not.toContain(CLAVE_DE_MENTIRA.slice(0, 12))
    await borrarClaveIA('grok')
    await expect(borrarClaveIA('grok')).rejects.toMatchObject({ motivo: 'no_existe' })
    expect(await traerClavesIA()).toHaveLength(1)
  })

  it('modelos: agregar, repetir, elegir, probar y quitar', async () => {
    await expect(interpretarComida('dos huevos')).rejects.toMatchObject({ code: 'SIN_MODELO' })
    const uno = await guardarModeloIA({ proveedor: 'claude', modelo: MODELO, nombre: null })
    const otro = { proveedor: 'openrouter', modelo: 'empresa/modelo', nombre: 'Otro' } as const
    const dos = await guardarModeloIA(otro)
    await expect(guardarModeloIA(otro)).rejects.toMatchObject({ code: '23505' })
    await elegirModeloIA(dos)
    await expect(interpretarComida('dos huevos')).rejects.toMatchObject({ code: 'SIN_CLAVE' })
    await elegirModeloIA(uno)
    await expect(elegirModeloIA(nuevoId())).rejects.toMatchObject({ motivo: 'no_existe' })
    expect((await traerModelosIA()).map((m) => [m.modelo, m.predeterminado])).toEqual([
      [MODELO, true],
      ['empresa/modelo', false],
    ])

    const pedidos = simularProveedor(proveedorQueAnda)
    await probarModeloIA(uno)
    expect(pedidos.map((p) => p.cabeceras.get('x-api-key'))).toEqual([CLAVE_DE_MENTIRA])
    expect((await traerModelosIA())[0].probado_en).not.toBeNull()

    simularProveedor(() => anota([]))
    await expect(probarModeloIA(uno)).rejects.toMatchObject({ code: 'RESPUESTA_INVALIDA' })
    await borrarModeloIA(dos)
    await expect(probarModeloIA(dos)).rejects.toMatchObject({ code: 'SIN_MODELO' })
  })

  it('interpretar: del catálogo real, y lo que no valida queda sin alimento', async () => {
    const alimentos = await traerAlimentos()
    const huevo = alimentos.find((a) => a.nombre === 'Huevo duro')!
    const pedidos = simularProveedor((p) =>
      anota([
        { fragmento: 'dos huevos', ...numerosDe(p, 'Huevo duro', 'unidad'), cantidad: 2, kcal: 9 },
        { fragmento: 'algo raro', alimento: 5000, cantidad: 1 },
      ])
    )
    expect(await interpretarComida('dos huevos y algo raro')).toEqual({
      modelo: MODELO,
      items: [
        {
          texto: 'dos huevos',
          alimento_id: huevo.id,
          porcion_id: huevo.porciones.find((p) => p.nombre === 'unidad')!.id,
          cantidad: 2,
          gramos: null,
        },
        { texto: 'algo raro', alimento_id: null, porcion_id: null, cantidad: 1, gramos: null },
      ],
    })
    // El catálogo entero, sin las bajas.
    for (const { nombre } of alimentos) expect(() => numerosDe(pedidos[0], nombre)).not.toThrow()
    expect(() => numerosDe(pedidos[0], 'Bola de fraile')).toThrow()
  })

  it.each([
    [401, 'authentication_error', 'auth'],
    [429, 'rate_limit_error', 'rate_limit'],
    [404, 'not_found_error', 'model_not_found'],
    [500, 'api_error', 'provider_error'],
  ])('un %i del proveedor llega como %s → %s, sin su mensaje', async (status, type, code) => {
    simularProveedor(() =>
      Response.json({ type: 'error', error: { type, message: 'detalle interno' } }, { status })
    )
    const fallo: unknown = await interpretarComida('dos huevos').catch((e: unknown) => e)
    expect(fallo).toMatchObject({ code })
    expect((fallo as Error).message).not.toContain('detalle')
  })

  it('otra persona no lee la clave, y copiada a su cuenta no se puede usar', async () => {
    const pedidos = simularProveedor(proveedorQueAnda)
    const { data } = await deAna.from('claves_ia').select('proveedor, cifrada, pista').single()
    conexion.cliente = deBeto
    try {
      await consentimientoEnLaBase.aceptar()
      expect(await traerClavesIA()).toEqual([])
      expect(await traerModelosIA()).toEqual([])
      expect((await deBeto.from('claves_ia').insert(data!)).error).toBeNull()
      const id = await guardarModeloIA({ proveedor: 'claude', modelo: MODELO, nombre: null })
      await expect(probarModeloIA(id)).rejects.toMatchObject({ code: 'CLAVE_ILEGIBLE' })
      expect(pedidos).toEqual([])
    } finally {
      conexion.cliente = deAna
    }
  })

  it('las bajas del catálogo común no figuran entre los archivados', async () => {
    expect(
      Number(
        apoyo.sql(
          'SELECT count(*) FROM antojo.alimentos WHERE dueno IS NULL AND archivado_en IS NOT NULL;'
        )[0]
      )
    ).toBeGreaterThan(0)
    expect(await traerAlimentosArchivados()).toEqual([])
  })

  it('exportar no lleva la clave, y borrar todo se la lleva', async () => {
    const todo = await exportarMisDatos(ana.id)
    expect(todo.modelos_ia).toMatchObject([{ modelo: MODELO }])
    expect(todo.claves_ia.map((c) => Object.keys(c).sort())).toEqual([
      ['created_at', 'proveedor', 'updated_at'],
    ])
    await borrarMisDatos()
    expect(apoyo.filasDe(ana)).toMatchObject({ claves_ia: 0, modelos_ia: 0 })
    expect(apoyo.filasDe(beto)).toMatchObject({ claves_ia: 1, modelos_ia: 1 })
  })
})
