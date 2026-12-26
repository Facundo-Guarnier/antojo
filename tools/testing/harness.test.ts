/**
 * @vitest-environment node
 *
 * ⚠️ El `node` de arriba es OBLIGATORIO. La config global usa `jsdom`, y bajo jsdom el
 * `Uint8Array` que devuelve `TextEncoder` pertenece a OTRO realm de JS que el de Node: `jose`
 * lo rechaza con un error que se lee absurdo —
 * "must be one of type ... or Uint8Array. Received an instance of Uint8Array".
 * Estos tests ⊥ tocan el DOM, asi que node es ademas lo correcto.
 *
 * Verifica el HARNESS en si, ⊥ una feature: que los dos mecanismos de
 * `src/test/integration-setup.ts` realmente aislan por usuario.
 *
 * Si este archivo falla, ⊥ confiar en el resto de los tests de RLS: significa que el harness
 * ⊥ esta imponiendo las reglas que dice imponer, y un test que pasa ⊥ prueba nada.
 *
 * Requiere: supa start && npm run db:reset
 */
import { describe, it, expect, afterAll } from 'vitest'
import {
  asUser,
  asAnon,
  withRollback,
  closeDb,
  USERS,
  SEED,
} from '../../src/test/integration-setup'

afterAll(async () => {
  await closeDb()
})

describe('Harness: camino de la app (PostgREST, como la app real)', () => {
  it('A ve su fila y ⊥ el de B', async () => {
    const a = await asUser('userA')
    const { data, error } = await a.from('projects').select('id, title')

    expect(error).toBeNull()
    const ids = (data ?? []).map((p) => p.id)
    expect(ids).toContain(SEED.filaDeA)
    expect(ids).not.toContain(SEED.filaDeB)
  })

  it('B ve su fila y ⊥ el de A', async () => {
    const b = await asUser('userB')
    const { data, error } = await b.from('projects').select('id')

    expect(error).toBeNull()
    const ids = (data ?? []).map((p) => p.id)
    expect(ids).toContain(SEED.filaDeB)
    expect(ids).not.toContain(SEED.filaDeA)
  })

  it('A ⊥ puede leer el proyecto de B ni pidiendolo por id', async () => {
    // Filtrar por un id ajeno ⊥ debe devolver error: devuelve VACIO. RLS ⊥ deniega, oculta.
    const a = await asUser('userA')
    const { data, error } = await a.from('projects').select('id').eq('id', SEED.filaDeB)

    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  it('un anonimo ⊥ ve ningun proyecto', async () => {
    const anon = asAnon()
    const { data } = await anon.from('projects').select('id')
    expect(data ?? []).toHaveLength(0)
  })
})

describe('Harness: camino SQL (impersonacion + rollback)', () => {
  it('impersonando a A solo ve las filas de A', async () => {
    await withRollback(USERS.userA.sub, async (tx) => {
      const filas = await tx`select id from [ESQUEMA].[TABLA-PRINCIPAL]`
      const ids = filas.map((f) => f.id)
      expect(ids).toContain(SEED.filaDeA)
      expect(ids).not.toContain(SEED.filaDeB)
    })
  })

  it('lo escrito adentro se ve antes del rollback', async () => {
    await withRollback(USERS.userA.sub, async (tx) => {
      await tx`
        insert into [ESQUEMA].[TABLA-PRINCIPAL] (user_id, title)
        values (${USERS.userA.sub}, 'temporal-del-harness')
      `
      const [{ count }] = await tx`
        select count(*)::int from [ESQUEMA].[TABLA-PRINCIPAL] where title = 'temporal-del-harness'
      `
      expect(count).toBe(1)
    })
  })

  it('y el rollback lo revierte: ⊥ queda nada', async () => {
    // Esta es la prueba de que el harness se limpia solo. Sin esto, los tests se contaminan
    // entre si y el orden de ejecucion empieza a importar.
    await withRollback(USERS.userA.sub, async (tx) => {
      const [{ count }] = await tx`
        select count(*)::int from [ESQUEMA].[TABLA-PRINCIPAL] where title = 'temporal-del-harness'
      `
      expect(count).toBe(0)
    })
  })

  it('el harness ⊥ corre como admin: RLS aplica de verdad', async () => {
    // Si `set local role authenticated` ⊥ funcionara, la conexion admin veria los 2 proyectos
    // y todos los tests de RLS pasarian sin probar nada. Este test detecta ese falso verde.
    await withRollback(USERS.userA.sub, async (tx) => {
      const [{ rol }] = await tx`select current_user as rol`
      expect(rol).toBe('authenticated')

      const [{ total }] = await tx`select count(*)::int as total from [ESQUEMA].[TABLA-PRINCIPAL]`
      expect(total).toBe(1) // solo el suyo, ⊥ los 2 del seed
    })
  })
})
