import { createRequire } from 'node:module'
import type { Page } from '@playwright/test'
import { anota, numerosDe } from '../apoyo/functions-de-ia'
import {
  abrirPlanear,
  abrirRegistrar,
  accionDe,
  agregarACompras,
  agregarAlimento,
  anotarAOjo,
  armarLista,
  ARROZ,
  cocinarEsto,
  completarEvento,
  configurarIA,
  crearHabitual,
  crearReceta,
  diaDesdeHoy,
  empezar,
  enLaHeladera,
  enLaSemana,
  expectSinDesborde,
  planearAOjo,
  registrado,
  renglonDeCompra,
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

/** Al ancho del teléfono más angosto no hay que correr nada de costado, tampoco adentro de la hoja abierta. */
async function revisarAngosto(page: Page, donde: string) {
  const antes = page.viewportSize()
  await page.setViewportSize({ width: 320, height: 640 })
  await expectSinDesborde(page)
  const hoja = page.getByRole('dialog')
  if (await hoja.isVisible()) {
    const sobra = await hoja.evaluate((e) => e.scrollWidth - e.clientWidth)
    expect(sobra, donde).toBeLessThanOrEqual(0)
  }
  await revisar(page, `${donde}, a 320 px`)
  if (antes) await page.setViewportSize(antes)
}

for (const modo of ['light', 'dark'] as const) {
  test(`las recetas y las compras no tienen violaciones de accesibilidad (${modo})`, async ({
    page,
    cuenta,
  }) => {
    test.setTimeout(120_000)
    const receta = 'Guiso de arroz con un nombre bastante más largo que lo habitual'
    const cerrar = async () => {
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
    }
    const ver = async (donde: string) => {
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
      await revisar(page, donde)
      await revisarAngosto(page, donde)
    }
    await page.emulateMedia({ colorScheme: modo })
    await empezar(page, cuenta)
    await page.goto('/comidas?pestana=recetas')
    await expect(page.getByText('Todavía no tenés recetas')).toBeVisible()
    await ver('recetas vacío')
    await page.goto('/comidas/nueva?tipo=receta')
    await page.getByRole('button', { name: 'Guardar receta' }).click()
    await expect(page.getByText('Agregá al menos un alimento.')).toBeVisible()
    await ver('receta nueva con errores')
    await crearReceta(page, receta, {
      rinde: 4,
      ingredientes: [
        { buscar: 'arroz', nombre: ARROZ, gramos: 600 },
        { buscar: 'puré de papas', nombre: 'Puré de papas con leche', gramos: 500 },
      ],
    })
    await ver('una receta')
    await page.getByRole('button', { name: 'Cociné esto', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Guardar en la heladera' })).toBeEnabled()
    await ver('cocinar')
    await cerrar()

    await page.goto('/semana')
    const planear = await abrirPlanear(page)
    await planear.getByRole('tab', { name: 'Recetas' }).click()
    await expect(planear.getByText('Para cocinar')).toBeVisible()
    await ver('planear una receta')
    await planear.getByRole('button', { name: receta }).click()
    await expect(planear).toBeHidden()
    await page.goto('/')
    await expect(page.getByRole('button', { name: `Cociné esto: ${receta}` })).toBeVisible()
    await ver('hoy con una receta planeada')

    await page.goto('/compras')
    await expect(page.getByText('Todavía no armaste la lista')).toBeVisible()
    await ver('compras vacío')
    await page.getByRole('button', { name: 'Armar la lista' }).click()
    await page.getByRole('radio', { name: 'Elegir los días' }).click()
    await ver('armar la lista')
    await cerrar()
    await armarLista(page, { desde: diaDesdeHoy(0), hasta: diaDesdeHoy(1) })
    await agregarACompras(page, 'Servilletas', '1 paquete')
    await renglonDeCompra(page, 'Servilletas').getByRole('checkbox').click()
    await agregarACompras(page, 'Detergente')
    await accionDe(page, 'Puré de papas con leche', 'Quitar de la lista')
    await page.getByText('Lo que quitaste (1)').click()
    await ver('compras con lista')
    await accionDe(page, 'Arroz blanco', 'Corregir la cantidad')
    await expect(page.getByRole('dialog', { name: /^Cuánto comprar/ })).toBeVisible()
    await ver('corregir la cantidad')
    await cerrar()
    await page.getByRole('button', { name: 'Actualizar con el plan' }).click()
    await expect(page.getByRole('dialog', { name: 'Actualizar con el plan' })).toBeVisible()
    await ver('actualizar la lista')

    await page.goto('/comidas?pestana=recetas')
    await page.getByRole('link', { name: receta, exact: true }).click()
    await cocinarEsto(page)
    await page.goto('/comidas?pestana=recetas')
    await expect(enLaHeladera(page, receta)).toBeVisible()
    await ver('recetas con algo en la heladera')
    await page.getByRole('button', { name: `Planear: ${receta}` }).click()
    await expect(page.getByRole('dialog', { name: /^Planear/ })).toBeVisible()
    await ver('planear una sobra')
    await cerrar()
    for (const [accion, hoja] of [
      ['Comí otra cantidad', /^Comí/],
      ['Ajustar lo que queda', /^Ajustar/],
    ] as const) {
      await page.getByRole('button', { name: `Más acciones de ${receta}` }).click()
      await page.getByRole('menuitem', { name: accion }).click()
      await expect(page.getByRole('dialog', { name: hoja })).toBeVisible()
      await ver(accion)
      await cerrar()
    }
    await page.goto('/')
    const registrar = await abrirRegistrar(page)
    await expect(registrar.getByRole('region', { name: 'En la heladera' })).toBeVisible()
    await ver('registrar con sobras')
    await registrar.getByRole('button', { name: receta }).first().click()
    await expect(registrado(page, receta)).toBeVisible()
    await accionDe(page, receta, 'Editar')
    await expect(page.getByRole('dialog', { name: 'Editar' })).toBeVisible()
    await ver('editar porciones')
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
  await expect(page.getByRole('tab', { name: 'Recetas' })).toBeFocused()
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
