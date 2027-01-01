// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { cifrarClave, descifrarClave } from '../../../supabase/functions/_shared/cifrado.ts'
import { ANA, BETO, CLAVE, MAESTRA } from './_servidor.ts'

const DE_ANA = { dueno: ANA, proveedor: 'claude' as const }
/** El CHECK de `claves_ia.cifrada` (supabase/migrations-draft/antojo_ia.sql). */
const CHECK_DE_LA_BASE = /^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22,}$/

describe('las claves cifradas', () => {
  it('se descifran con la misma cuenta y proveedor', async () => {
    const cifrada = await cifrarClave(CLAVE, DE_ANA, MAESTRA)
    expect(await descifrarClave(cifrada, DE_ANA, MAESTRA)).toBe(CLAVE)
  })

  it('no contienen la clave y nunca salen dos iguales', async () => {
    const una = await cifrarClave(CLAVE, DE_ANA, MAESTRA)
    const otra = await cifrarClave(CLAVE, DE_ANA, MAESTRA)
    expect(una).not.toContain(CLAVE)
    expect(Buffer.from(una.split('.')[2], 'base64url').toString('latin1')).not.toContain('clave')
    expect(una).not.toBe(otra)
    expect(una.split('.')[1]).not.toBe(otra.split('.')[1])
  })

  it.each([8, 9, 10, 500])('con %i caracteres entran en la columna', async (largo) => {
    const cifrada = await cifrarClave('x'.repeat(largo), DE_ANA, MAESTRA)
    expect(cifrada).toMatch(CHECK_DE_LA_BASE)
    expect(cifrada.length).toBeLessThanOrEqual(1000)
    expect(await descifrarClave(cifrada, DE_ANA, MAESTRA)).toHaveLength(largo)
  })

  it.each([
    ['de otra persona', { dueno: BETO, proveedor: 'claude' as const }, MAESTRA],
    ['de otro proveedor', { dueno: ANA, proveedor: 'grok' as const }, MAESTRA],
    ['con otra clave maestra', DE_ANA, Buffer.alloc(32, 8).toString('base64')],
  ])('no se descifran como si fueran %s', async (_caso, de, maestra) => {
    const cifrada = await cifrarClave(CLAVE, DE_ANA, MAESTRA)
    await expect(descifrarClave(cifrada, de, maestra)).rejects.toMatchObject({
      code: 'CLAVE_ILEGIBLE',
    })
  })

  it('no se descifran si se alteraron', async () => {
    const [v, iv, datos] = (await cifrarClave(CLAVE, DE_ANA, MAESTRA)).split('.')
    const cambiado = (datos[0] === 'A' ? 'B' : 'A') + datos.slice(1)
    for (const rota of [`${v}.${iv}.${cambiado}`, `v2.${iv}.${datos}`, CLAVE, '']) {
      await expect(descifrarClave(rota, DE_ANA, MAESTRA)).rejects.toMatchObject({
        code: 'CLAVE_ILEGIBLE',
      })
    }
  })

  it.each([
    ['vacía', ''],
    ['de 16 bytes', Buffer.alloc(16, 7).toString('base64')],
    ['que no es base64', '¡no!'],
  ])('una clave maestra %s es un error nuestro, no de la persona', async (_caso, maestra) => {
    await expect(cifrarClave(CLAVE, DE_ANA, maestra)).rejects.toMatchObject({
      code: 'ERROR_INTERNO',
      status: 500,
    })
  })
})
