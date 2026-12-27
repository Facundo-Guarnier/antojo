import { filasDe, USUARIOS_DEMO } from './apoyo/cuentas'
import { anotarAOjo, consentir, empezar, entrar, irA, registrado, titulo } from './apoyo/pasos'
import { expect, test } from './apoyo/prueba'

const sesionGuardada = () =>
  Object.keys(localStorage).filter((clave) => /^sb-.*-auth-token/.test(clave))

test('entrar y dar el consentimiento lleva adentro, y al recargar sigue ahí', async ({
  page,
  cuenta,
}) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/entrar$/)
  await entrar(page, cuenta)

  await expect(titulo(page, 'Antes de empezar')).toBeVisible()
  expect(filasDe(cuenta).preferencias).toBe(0)
  // Escribir la dirección a mano no lo saltea.
  await page.goto('/comidas')
  await expect(titulo(page, 'Antes de empezar')).toBeVisible()
  await page.goto('/')

  await consentir(page)
  expect(filasDe(cuenta).preferencias).toBe(1)
  await page.reload()
  await expect(titulo(page, 'Hoy')).toBeVisible()
})

test('una contraseña equivocada no entra', async ({ page, cuenta }) => {
  await entrar(page, { ...cuenta, clave: 'otra-clave' })
  await expect(page.getByText('El email o la contraseña no son correctos.')).toBeVisible()
  expect(await page.evaluate(sesionGuardada)).toEqual([])
})

test('si el servidor falla al entrar, no culpa a la contraseña', async ({ page, cuenta }) => {
  await page.route('**/auth/v1/token?*', (ruta) => ruta.fulfill({ status: 503, json: {} }))
  await entrar(page, cuenta)
  await expect(page.getByText('No se pudo entrar. Probá de nuevo en un momento.')).toBeVisible()
})

test('una cuenta sin Antojo ve «Sin acceso» y puede salir', async ({ page }) => {
  const { email } = USUARIOS_DEMO.sinAcceso
  await entrar(page, USUARIOS_DEMO.sinAcceso)
  await expect(titulo(page, 'Sin acceso')).toBeVisible()
  await expect(page.getByText(email)).toBeVisible()
  await page.goto('/comidas')
  await expect(titulo(page, 'Sin acceso')).toBeVisible()

  await page.getByRole('button', { name: 'Salir y entrar con otra cuenta' }).click()
  await expect(titulo(page, 'Entrar')).toBeVisible()
})

test('una cuenta con dos pasos no entra por el login propio', async ({ page }) => {
  await entrar(page, USUARIOS_DEMO.superadmin)
  await expect(page.getByText('Esta cuenta tiene verificación en dos pasos.')).toBeVisible()
  expect(await page.evaluate(sesionGuardada)).toEqual([])
  await page.goto('/')
  await expect(titulo(page, 'Entrar')).toBeVisible()
})

test('al salir y entrar con otra cuenta no se ve nada de la anterior', async ({
  page,
  cuenta,
  otraCuenta,
}) => {
  await empezar(page, cuenta)
  await anotarAOjo(page, 'Guiso de la primera', '400')

  await irA(page, 'Ajustes')
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(titulo(page, 'Entrar')).toBeVisible()
  await page.goBack()
  await expect(titulo(page, 'Entrar')).toBeVisible()

  await empezar(page, otraCuenta)
  await expect(page.getByText('Todavía no anotaste nada')).toBeVisible()
  await expect(page.getByText('Guiso de la primera')).toHaveCount(0)
})

test('si en otra pestaña entra otra cuenta, esta deja de mostrar los datos de la anterior', async ({
  page,
  context,
  cuenta,
  otraCuenta,
}) => {
  await empezar(page, cuenta)
  await anotarAOjo(page, 'Guiso de la primera', '400')

  const otraPestana = await context.newPage()
  await entrar(otraPestana, otraCuenta)
  await expect(titulo(otraPestana, 'Antes de empezar')).toBeVisible()

  await expect(titulo(page, 'Antes de empezar')).toBeVisible()
  await consentir(page)
  await expect(registrado(page, 'Guiso de la primera')).toHaveCount(0)
  await expect(page.getByText('Todavía no anotaste nada')).toBeVisible()
})
