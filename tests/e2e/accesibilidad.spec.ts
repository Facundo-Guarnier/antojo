import { createRequire } from 'node:module'
import type { Page } from '@playwright/test'
import {
  abrirRegistrar,
  agregarAlimento,
  anotarAOjo,
  ARROZ,
  crearHabitual,
  empezar,
  registrado,
  titulo,
} from './apoyo/pasos'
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

test('registrar, corregir y borrar solo con el teclado', async ({ page, cuenta, isMobile }) => {
  const foco = page.locator(':focus')
  /** Va con el teclado hasta el control: si no se llega, falla. */
  async function llegarA(rol: Parameters<Page['getByRole']>[0], nombre: string, tecla = 'Tab') {
    const destino = page.getByRole(rol, { name: nombre, exact: true }).first()
    await expect(destino).toBeVisible()
    for (let i = 0; i < 40; i++) {
      if (await destino.evaluate((e) => e === document.activeElement)) return
      await page.keyboard.press(tecla)
    }
    throw new Error(`Con ${tecla} no se llega a «${nombre}»`)
  }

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
