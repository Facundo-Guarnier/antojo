import { createRequire } from 'node:module'
import type { Page } from '@playwright/test'
import { anota, numerosDe } from '../apoyo/functions-de-ia'
import {
  abrirPlanear,
  abrirRegistrar,
  agregarAlimento,
  anotarAOjo,
  ARROZ,
  completarEvento,
  configurarIA,
  crearHabitual,
  diaDesdeHoy,
  empezar,
  enLaSemana,
  planearAOjo,
  registrado,
  tarjetaDeHoy,
  titulo,
} from './apoyo/pasos'
import { servirFunctionsDeIA } from './apoyo/ia'
import { expect, test } from './apoyo/prueba'

/** `axe-core` ya viene con `eslint-plugin-jsx-a11y`. */
const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js')

declare global {
  interface Window {
    axe: {
      run: (opciones: object) => Promise<{
        violations: { id: string; impact: string; nodes: { html: string }[] }[]
        passes: unknown[]
      }>
    }
  }
}

/** Sin violaciones de WCAG 2.2 AA en lo que hay ahora en pantalla. */
async function revisar(page: Page, donde: string) {
  // Una animación a medias mide colores que nadie llega a leer.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => null))
    )
  )
  if (!(await page.evaluate(() => 'axe' in window))) await page.addScriptTag({ path: AXE })
  const { fallas, pasaron } = await page.evaluate(async () => {
    const r = await window.axe.run({
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
    })
    return {
      pasaron: r.passes.length,
      fallas: r.violations.map((v) => [
        v.id,
        v.impact,
        ...v.nodes.map((n) => n.html.slice(0, 200)),
      ]),
    }
  })
  expect(pasaron, donde).toBeGreaterThan(0)
  expect(fallas, donde).toEqual([])
}

for (const modo of ['light', 'dark'] as const) {
  test(`las pantallas no tienen violaciones de accesibilidad (${modo})`, async ({
    page,
    cuenta,
  }) => {
    await page.emulateMedia({ colorScheme: modo })
    await page.goto('/entrar')
    await expect(titulo(page, 'Entrar')).toBeVisible()
    await revisar(page, 'entrar')
    await empezar(page, cuenta)
    await revisar(page, 'hoy vacío')
    await crearHabitual(page, 'Arroz con lentejas')
    await revisar(page, 'comidas')

    await page.goto('/')
    await anotarAOjo(page, 'Empanadas')
    await revisar(page, 'hoy')
    await abrirRegistrar(page)
    await expect(page.getByRole('dialog').getByText('Arroz con lentejas')).toBeVisible()
    await revisar(page, 'registrar')
    await page.getByRole('tab', { name: 'Alimentos' }).click()
    await agregarAlimento(page, 'arroz', ARROZ)
    await revisar(page, 'registrar alimentos')

    await page.goto('/semana')
    await planearAOjo(page, 'Sopa planeada', '180')
    await revisar(page, 'semana')
    const planear = await abrirPlanear(page)
    await expect(planear.getByText('Arroz con lentejas')).toBeVisible()
    await revisar(page, 'planear')
    await page.keyboard.press('Escape')
    await expect(planear).toBeHidden()
    await page.getByRole('button', { name: 'Acciones de Sopa planeada' }).click()
    await page.getByRole('menuitem', { name: 'Copiar a otro día' }).click()
    await expect(page.getByRole('dialog', { name: /^Copiar/ })).toBeVisible()
    await revisar(page, 'copiar')
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Comí esto: Sopa planeada' })).toBeVisible()
    await revisar(page, 'hoy con algo planeado')
    await page.goto(`/eventos/nuevo?dia=${diaDesdeHoy(-1)}`)
    await revisar(page, 'evento nuevo')
    await completarEvento(page, { tipo: 'Cita', nombre: 'Salida', criterios: ['liviano'] })
    await expect(page.getByRole('radiogroup', { name: 'Energía' })).toBeVisible()
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0)
    await revisar(page, 'evento')

    for (const [ruta, nombre] of [
      ['/comidas?pestana=alimentos', 'Comidas'],
      ['/comidas/nueva', 'Comida nueva'],
      ['/ajustes', 'Ajustes'],
      ['/ajustes/objetivos', /objetivos/i],
    ] as const) {
      await page.goto(ruta)
      await expect(titulo(page, nombre)).toBeVisible()
      await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0)
      await revisar(page, ruta)
    }
  })
}

for (const modo of ['light', 'dark'] as const) {
  test(`la carga por texto no tiene violaciones de accesibilidad (${modo})`, async ({
    page,
    cuenta,
  }) => {
    await page.emulateMedia({ colorScheme: modo })
    await empezar(page, cuenta)
    await servirFunctionsDeIA(page)
    await page.goto('/ajustes/ia')
    await expect(page.getByText('Sin clave')).toHaveCount(4)
    await revisar(page, 'IA sin configurar')
    await page.getByRole('button', { name: 'Cargar la clave de Gemini' }).click()
    await revisar(page, 'cargar una clave')
    await configurarIA(page)
    await revisar(page, 'IA configurada')
    await page.getByRole('button', { name: 'Agregar modelo' }).click()
    await revisar(page, 'agregar un modelo')

    await servirFunctionsDeIA(page, (pedido) =>
      anota([
        { fragmento: 'arroz', ...numerosDe(pedido, ARROZ), cantidad: 1 },
        { fragmento: 'algo raro', cantidad: 1 },
      ])
    )
    await page.goto('/')
    const hoja = await abrirRegistrar(page, 'Escribir')
    await hoja.getByLabel('Qué comiste').fill('arroz y algo raro')
    await revisar(page, 'escribir')
    await hoja.getByRole('button', { name: 'Interpretar' }).click()
    await expect(hoja.getByRole('heading', { name: 'Esto entendimos' })).toBeVisible()
    await revisar(page, 'lo entendido')
  })
}

/** Va con el teclado hasta el control: si no se llega, falla. */
const conTeclado =
  (page: Page) =>
  async (rol: Parameters<Page['getByRole']>[0], nombre: string, tecla = 'Tab') => {
    const destino = page.getByRole(rol, { name: nombre, exact: true }).first()
    await expect(destino).toBeVisible()
    for (let i = 0; i < 40; i++) {
      if (await destino.evaluate((e) => e === document.activeElement)) return
      await page.keyboard.press(tecla)
    }
    throw new Error(`Con ${tecla} no se llega a «${nombre}»`)
  }

test('planear, mover y confirmar solo con el teclado', async ({ page, cuenta }) => {
  const foco = page.locator(':focus')
  const llegarA = conTeclado(page)
  await empezar(page, cuenta)
  await page.goto('/semana')
  const agregar = tarjetaDeHoy(page).getByRole('button', { name: /^Agregar/ })
  await agregar.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: /^Planear/ })).toBeVisible()
  await llegarA('tab', 'Habituales')
  await page.keyboard.press('ArrowRight')
  await llegarA('textbox', 'Qué comida')
  await page.keyboard.type('Sopa')
  await page.keyboard.press('Enter')
  await expect(enLaSemana(page, 'Sopa')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(agregar).toBeFocused()

  await llegarA('button', 'Acciones de Sopa', 'Shift+Tab')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitem', { name: 'Editar' })).toBeFocused()
  await page.keyboard.type('mov')
  await expect(page.getByRole('menuitem', { name: 'Mover' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: /^Mover/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(foco).toHaveAttribute('aria-label', 'Acciones de Sopa')

  await page.goto('/')
  await llegarA('button', 'Comí esto: Sopa')
  await page.keyboard.press('Enter')
  await expect(registrado(page, 'Sopa')).toHaveCount(1)
  // El botón se fue con la planeada: el foco no vuelve al principio de la página.
  await expect(page.locator('body')).not.toBeFocused()
})

test('registrar, corregir y borrar solo con el teclado', async ({ page, cuenta, isMobile }) => {
  const foco = page.locator(':focus')
  const llegarA = conTeclado(page)

  await page.goto('/entrar')
  await llegarA('textbox', 'Email')
  await page.keyboard.type(cuenta.email)
  await page.keyboard.press('Tab')
  await page.keyboard.type(cuenta.clave)
  await page.keyboard.press('Enter')
  await expect(titulo(page, 'Antes de empezar')).toBeVisible()
  await llegarA('button', 'Dar mi consentimiento y empezar')
  await page.keyboard.press('Enter')
  await expect(titulo(page, 'Hoy')).toBeVisible()

  await llegarA('button', 'Registrar')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await llegarA('tab', 'Lo de siempre')
  await page.keyboard.press('ArrowRight')
  await llegarA('searchbox', 'Buscar un alimento para agregar')
  await page.keyboard.type('arroz')
  await expect(page.getByRole('list', { name: 'Resultados' })).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(foco).toContainText('Arroz')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('list', { name: 'Alimentos agregados' })).toBeVisible()
  await expect(foco).toHaveAttribute('aria-label', 'Buscar un alimento para agregar')
  await llegarA('textbox', 'Nombre')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Arroz solo')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(registrado(page, 'Arroz solo')).toHaveCount(1)
  await expect(foco).toHaveText(/Registrar/)

  // En el teléfono el botón flotante está después de la lista.
  await llegarA('button', 'Acciones de Arroz solo', isMobile ? 'Shift+Tab' : 'Tab')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitem', { name: 'Editar' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Editar' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(foco).toHaveAttribute('aria-label', 'Acciones de Arroz solo')

  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitem', { name: 'Editar' })).toBeFocused()
  await page.keyboard.press('End')
  await expect(page.getByRole('menuitem', { name: 'Borrar' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await llegarA('button', 'Borrar')
  await page.keyboard.press('Enter')
  await expect(registrado(page, 'Arroz solo')).toHaveCount(0)
  await expect(page.locator('body')).not.toBeFocused()
})
