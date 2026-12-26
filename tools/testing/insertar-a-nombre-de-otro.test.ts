/**
 * @vitest-environment node
 *
 * **Un cliente ⊥ puede crear filas a nombre de otro usuario**, aunque mande el `user_id` él mismo.
 *
 * ## Por qué este test existe, y por qué ⊥ es obvio
 *
 * El código del cliente pone `user_id` en cada `insert` — lo saca de la sesión, pero es el cliente
 * quien lo escribe. Un analizador estático lo marca como *"el cliente escribe un campo de
 * autorización"* (`react-doctor/supabase-client-owned-authz-field`) y **tiene razón en general**:
 * si la base confiara en ese valor, cualquiera se crearía filas ajenas.
 *
 * Acá ⊥ confía, y el motivo es sutil: las policies suelen ser `FOR ALL` con `USING
 * (auth.uid() = user_id)` y **⊥ declaran `WITH CHECK`**. Leído rápido parece que ⊥ hay chequeo en
 * la escritura. Postgres, cuando falta `WITH CHECK`, **usa el `USING` también para escribir** ∴ el
 * insert ajeno se rechaza. Ese comportamiento ⊥ está escrito en ningún lado del repo: vive en la
 * semántica de Postgres.
 *
 * ∴ este archivo fija lo que sostiene la seguridad de las tablas centrales. Si algún día
 * alguien agrega un `WITH CHECK` distinto, cambia una policy a `FOR INSERT`, o "simplifica" el
 * `USING`, esto cae acá y ⊥ en producción.
 *
 * Copiar a `tests/rls/`. Requiere: supa start && seed aplicado.
 */
import { describe, it, expect, afterAll } from 'vitest'
import { asUser, closeDb, USERS } from '../../src/test/integration-setup'

afterAll(async () => {
  await closeDb()
})

/**
 * [COMPLETAR POR PROYECTO] Fila mínima válida por tabla, con el `user_id` como parámetro.
 * Poner las tablas que el CLIENTE inserta con un `user_id` que él mismo escribe.
 */
const FILAS: Array<[string, (userId: string) => Record<string, unknown>]> = [
  ['proyectos', (user_id) => ({ title: 'RLS ajeno', status: 'idea', user_id })],
  ['notas', (user_id) => ({ content: 'RLS ajeno', user_id })],
]

describe('RLS: escribir con el user_id de otro', () => {
  it.each(FILAS)('`%s`: userA ⊥ puede insertar a nombre de userB', async (tabla, fila) => {
    const a = await asUser('userA')

    const { error } = await a.from(tabla).insert(fila(USERS.userB.sub))

    // El insert ! fallar. Si esto pasa a `null`, cualquiera puede sembrar filas en la cuenta
    // de otro — y las vería el dueño como propias.
    expect(error, `el insert a nombre de otro fue ACEPTADO en ${tabla}`).not.toBeNull()
    expect(error?.message ?? '').toMatch(/row-level security/i)
  })

  it.each(FILAS)('`%s`: y el mismo cliente SÍ puede insertar lo suyo', async (tabla, fila) => {
    // Sin esto, "falló" es ambiguo: podría ser un cliente mal armado o una columna que falta,
    // y el test daría verde por el motivo equivocado.
    const a = await asUser('userA')

    const { data, error } = await a.from(tabla).insert(fila(USERS.userA.sub)).select('id').single()

    expect(error).toBeNull()
    expect(data?.id).toBeTruthy()

    if (data?.id) await a.from(tabla).delete().eq('id', data.id)
  })
})
