import type { Page } from '@playwright/test'
import { filasDe, sql } from './apoyo/cuentas'
import {
  abrirPlanear,
  completarEvento,
  diaDesdeHoy,
  empezar,
  enLaSemana,
  expectSinDesborde,
  irA,
  tarjetaDeHoy,
  titulo,
} from './apoyo/pasos'
import { expect, test } from './apoyo/prueba'

test.beforeEach(({ page, cuenta }) => empezar(page, cuenta))

const INTIMO = { tipo: 'Noche íntima', nombre: 'Aniversario inventado', criterios: ['sin ajo'] }
const DELATA = /íntim|intim|aniversario|sin ajo|encuentro|deseo del|cita/i

/** Nada del evento en lo que se ve, en los nombres accesibles, en la dirección ni en el título de la pestaña. */
async function esperarQueNoDelate(page: Page) {
  const deLaPagina = () =>
    page.evaluate(() => {
      const copia = document.body.cloneNode(true) as HTMLElement
      // Lo plegado no se ve ni se lee hasta abrirlo.
      copia.querySelectorAll('details > :not(summary), script, style').forEach((e) => e.remove())
      return copia.outerHTML
    })
  await expect.poll(deLaPagina).not.toMatch(DELATA)
  expect(`${page.url()} ${await page.title()}`).not.toMatch(DELATA)
}

test('un evento con criterios: se crea desde la semana y afuera solo se ve la marca', async ({
  page,
  cuenta,
}) => {
  await irA(page, 'Semana')
  const hoja = await abrirPlanear(page)
  await hoja.getByRole('button', { name: 'Crear un evento este día' }).click()
  await completarEvento(page, { ...INTIMO, criterios: ['liviano', 'sin ajo'] })
  await expect(page).toHaveTitle('Evento · Antojo')
  await expect(page.getByRole('listitem').filter({ hasText: /^sin ajo$/ })).toBeVisible()
  // Lo que se avisa puede verse de pasada.
  await expect(page.getByText('Guardaste el evento.')).toBeVisible()
  await expect(
    page.getByRole('navigation', { name: 'Navegación principal' }).locator('[aria-current="page"]')
  ).toHaveText('Semana')

  // Otro, de un tipo cualquiera: la marca tiene que ser la misma.
  await page.goto(`/eventos/nuevo?dia=${diaDesdeHoy(0)}`)
  await completarEvento(page, { tipo: 'Reunión' })

  await irA(page, 'Semana')
  const enSemana = tarjetaDeHoy(page).getByRole('link', { name: /^Evento \d$/ })
  await expect(enSemana).toHaveCount(2)
  await esperarQueNoDelate(page)
  const marcas = await enSemana.evaluateAll((e) => e.map((x) => x.innerHTML.replace(/\d$/, '')))
  expect(marcas[0]).toBe(marcas[1])

  await irA(page, 'Hoy')
  const enHoy = page.getByRole('region', { name: 'Eventos' }).getByRole('link', { name: /^Evento/ })
  await expect(enHoy).toHaveCount(2)
  await expect(page.getByText('Ideas para hoy')).toBeVisible()
  await esperarQueNoDelate(page)

  const [id] = sql(
    `SELECT id FROM antojo.eventos WHERE dueno = '${cuenta.id}' AND tipo = 'intimo';`
  )
  await page.locator(`a[href="/eventos/${id}"]`).click()
  await expect(titulo(page, INTIMO.nombre)).toBeVisible()
})

test('«¿cómo salió?» se contesta con toques, queda guardado y no se vuelve a preguntar', async ({
  page,
  cuenta,
}) => {
  await page.goto(`/eventos/nuevo?dia=${diaDesdeHoy(-1)}`)
  await completarEvento(page, INTIMO)
  await irA(page, 'Hoy')
  const pregunta = page.getByRole('link', { name: /¿Cómo salió\?/ })
  await expect(pregunta).toContainText('Evento · ayer')
  await esperarQueNoDelate(page)

  await pregunta.click()
  const valor = (escala: string, n: number) =>
    page.getByRole('radiogroup', { name: escala }).getByRole('radio', { name: String(n) })
  await valor('En general', 4).click()
  await valor('Calidad del encuentro', 5).click()
  await page.getByLabel('Comentario').fill('Todo inventado.')
  await page.getByLabel('Comentario').blur()
  const guardado = () =>
    sql(
      `SELECT salio, encuentro, digestion IS NULL, comentario FROM antojo.eventos WHERE dueno = '${cuenta.id}';`
    )
  await expect.poll(guardado).toEqual(['4|5|t|Todo inventado.'])

  await page.reload()
  await expect(valor('Calidad del encuentro', 5)).toBeChecked()
  await expect(page.getByLabel('Comentario')).toHaveValue('Todo inventado.')
  await irA(page, 'Hoy')
  await expect(page.getByText('No hay ninguno para hoy.')).toBeVisible()
  await expect(pregunta).toHaveCount(0)
})

test('se planea para el evento, y al borrarlo la comida queda', async ({ page, cuenta }) => {
  await page.goto(`/eventos/nuevo?dia=${diaDesdeHoy(0)}`)
  await completarEvento(page, INTIMO)
  const planear = page.getByRole('button', { name: 'Planear una comida' })
  await planear.click()
  const hoja = page.getByRole('dialog', { name: /^Planear/ })
  await hoja.getByRole('tab', { name: 'A ojo' }).click()
  await hoja.getByLabel('Qué comida').fill('Ensalada')
  await hoja.getByRole('button', { name: 'Planear', exact: true }).click()
  await expect(hoja).toBeHidden()
  await expect(planear).toBeFocused()
  await expect(page.getByText(/para este evento/)).toBeVisible()

  await page.getByRole('button', { name: 'Más acciones' }).click()
  await page.getByRole('menuitem', { name: 'Borrar' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Borrar' }).click()
  await expect(titulo(page, 'Hoy')).toBeVisible()
  expect(filasDe(cuenta)).toMatchObject({ eventos: 0, plan: 1 })
  await irA(page, 'Semana')
  await expect(enLaSemana(page, 'Ensalada')).toBeVisible()
  await page.goBack()
  await expect(titulo(page, 'Hoy')).toBeVisible()
})

test('editar cambia criterios y nombre sin tocar lo contestado', async ({ page, cuenta }) => {
  await page.goto(`/eventos/nuevo?dia=${diaDesdeHoy(-1)}`)
  await completarEvento(page, INTIMO)
  await page.getByRole('radiogroup', { name: 'Energía' }).getByRole('radio', { name: '3' }).click()
  await expect
    .poll(() => sql(`SELECT energia FROM antojo.eventos WHERE dueno = '${cuenta.id}';`))
    .toEqual(['3'])
  await page.getByRole('link', { name: 'Editar' }).click()
  await page.getByRole('button', { name: 'sin ajo', pressed: true }).click()
  await page.getByLabel('Nombre (opcional)').fill('Otro nombre')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(titulo(page, 'Otro nombre')).toBeVisible()
  expect(
    sql(
      `SELECT nombre, cardinality(criterios), energia FROM antojo.eventos WHERE dueno = '${cuenta.id}';`
    )
  ).toEqual(['Otro nombre|0|3'])
})

test('otra cuenta no puede abrirlo con la dirección', async ({ page, browser, otraCuenta }) => {
  await page.goto('/eventos/nuevo')
  await completarEvento(page, INTIMO)
  const direccion = page.url()
  const contexto = await browser.newContext()
  try {
    const otra = await contexto.newPage()
    await empezar(otra, otraCuenta)
    await otra.goto(direccion)
    await expect(otra.getByText('Este evento no está')).toBeVisible()
    await expect(otra.getByText(INTIMO.nombre)).toHaveCount(0)
  } finally {
    await contexto.close()
  }
})

test('en un teléfono angosto entran el formulario y el evento', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto(`/eventos/nuevo?dia=${diaDesdeHoy(-1)}`)
  await expect(titulo(page, 'Evento nuevo')).toBeVisible()
  await page.getByRole('radio', { name: 'Noche íntima' }).click()
  await expect(page.getByText(/porción moderada/)).toBeVisible()
  await expectSinDesborde(page)
  await completarEvento(page, {
    ...INTIMO,
    criterios: ['un criterio escrito bien largo, con comas'],
  })
  await expect(page.getByRole('radiogroup', { name: 'Energía' })).toBeVisible()
  await expectSinDesborde(page)
})
