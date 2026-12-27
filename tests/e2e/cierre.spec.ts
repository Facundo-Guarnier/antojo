import { filasDe } from './apoyo/cuentas'
import { empezar } from './apoyo/pasos'
import { expect, test } from './apoyo/prueba'

test('el cierre del día se guarda solo y sigue ahí al recargar', async ({ page, cuenta }) => {
  await empezar(page, cuenta)
  const valor = (escala: string, n: number) =>
    page.getByRole('radiogroup', { name: escala }).getByRole('radio', { name: String(n) })

  await valor('Energía', 4).click()
  await valor('Digestión', 2).click()
  await valor('Deseo', 3).click()
  await valor('Cómo dormiste', 5).click()
  await page.getByLabel('Horas de sueño').fill('7,5')
  await page.getByLabel('Notas').fill('Almorcé tarde.')
  await page.getByRole('switch', { name: 'Día completo' }).click()
  await expect(page.getByText('Guardado', { exact: true })).toHaveCount(7)
  // Las sensaciones son opcionales: tocar la elegida la borra.
  await valor('Deseo', 3).click()
  await expect.poll(() => filasDe(cuenta).sensaciones).toBe(2)

  await page.reload()
  await expect(valor('Energía', 4)).toBeChecked()
  await expect(valor('Digestión', 2)).toBeChecked()
  await expect(valor('Deseo', 3)).not.toBeChecked()
  await expect(valor('Cómo dormiste', 5)).toBeChecked()
  await expect(page.getByLabel('Horas de sueño')).toHaveValue('7,5')
  await expect(page.getByLabel('Notas')).toHaveValue('Almorcé tarde.')
  await expect(page.getByRole('switch', { name: 'Día completo' })).toBeChecked()
  expect(filasDe(cuenta)).toMatchObject({ dias: 1, sensaciones: 2, registros: 0 })

  await page.getByRole('button', { name: /anterior/i }).click()
  await expect(valor('Energía', 4)).not.toBeChecked()
  await expect(page.getByLabel('Notas')).toHaveValue('')
})
