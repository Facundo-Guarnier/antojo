import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { claves } from '@/datos/claves'
import type { Objetivo } from '@/datos/objetivos'
import { diaDeHoy } from '@/lib/dia'
import Ajustes from '@/paginas/Ajustes'
import PaginaDeObjetivos from '@/paginas/ajustes/PaginaDeObjetivos'
import { CON_NUMEROS, montar } from '../comidas/_montar'

interface Pedido {
  metodo: string
  url: string
  cuerpo: unknown
}
const { pedir } = vi.hoisted(() => ({ pedir: vi.fn<(p: Pedido) => Response | undefined>() }))
vi.mock('@/lib/supabase', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  return {
    supabase: createClient('http://base.prueba', 'clave', {
      db: { schema: 'antojo' },
      auth: { persistSession: false },
      global: {
        fetch: async (url, o) =>
          pedir({
            metodo: o?.method ?? 'GET',
            url: String(url),
            cuerpo: o?.body ? JSON.parse(String(o.body)) : undefined,
          }) ?? Response.json([]),
      },
    }),
  }
})

const PANTALLAS = [
  { path: '/ajustes', element: <Ajustes /> },
  { path: '/ajustes/objetivos', element: <PaginaDeObjetivos /> },
]
const VIEJO: Objetivo = {
  id: 'o1',
  vigente_desde: '2026-03-10',
  kcal: 1234,
  proteinas_g: null,
  carbohidratos_g: null,
  grasas_g: null,
  fibra_g: 22.5,
}
const TODO: Parameters<typeof montar>[2] = [CON_NUMEROS, [claves.objetivos('u1'), [VIEJO]]]
const abrir = (ruta: string, datos = TODO) => montar(PANTALLAS, ruta, datos)
const boton = (name: string | RegExp) => screen.getByRole('button', { name })
const campo = (name: string | RegExp) => screen.getByRole('textbox', { name })
const escrituras = () => pedir.mock.calls.map(([p]) => p).filter((p) => p.metodo !== 'GET')
const falla = () => Response.json({ code: 'XX000', message: 'x' }, { status: 500 })

beforeEach(() => {
  pedir.mockReset()
  pedir.mockImplementation((p) =>
    p.metodo === 'GET' && p.url.includes('/objetivos?') ? Response.json([VIEJO]) : undefined
  )
})

it('muestra los objetivos que valen hoy, y los calla con los números ocultos', () => {
  abrir('/ajustes')
  expect(screen.getByText(/1\.?234 kcal · Fibra 22,5 g/)).toBeVisible()
})

it('con los números ocultos no muestra los objetivos', () => {
  abrir('/ajustes', [
    [claves.preferencias('u1'), { ocultar_numeros: true, consentimiento_en: null }],
    TODO[1],
  ])
  expect(screen.getByRole('switch')).toBeChecked()
  expect(screen.queryByText(/kcal/)).toBeNull()
})

it('ocultar números se guarda al instante, y si falla vuelve', async () => {
  pedir.mockImplementation((p) => (p.metodo === 'POST' ? falla() : undefined))
  const { usuario } = abrir('/ajustes')
  const interruptor = screen.getByRole('switch', { name: 'Ocultar calorías y nutrientes' })
  await usuario.click(interruptor)
  expect(await screen.findByText('No se pudo guardar el cambio.')).toBeInTheDocument()
  expect(interruptor).not.toBeChecked()
  expect(escrituras()[0].cuerpo).toEqual({ ocultar_numeros: true })
})

it('borrar todo pide la palabra, ofrece exportar y no cierra si falla', async () => {
  pedir.mockImplementation((p) => (p.url.includes('borrar_mis_datos') ? falla() : undefined))
  const { usuario } = abrir('/ajustes')
  await usuario.click(boton('Borrar todo'))
  const dialogo = await screen.findByRole('dialog', { name: '¿Borrar todos tus datos?' })
  const confirmar = within(dialogo).getByRole('button', { name: 'Borrar todo' })
  expect(within(dialogo).getByRole('button', { name: 'Exportar mis datos' })).toBeVisible()
  expect(dialogo).toHaveAccessibleDescription(
    /lo que planeaste, tus eventos con lo que contestaste/
  )
  expect(confirmar).toBeDisabled()
  await usuario.type(within(dialogo).getByRole('textbox'), 'borra')
  expect(confirmar).toBeDisabled()
  await usuario.type(within(dialogo).getByRole('textbox'), 'r')
  expect(escrituras()).toHaveLength(0)
  await usuario.click(confirmar)
  expect(await within(dialogo).findByText(/No pudimos confirmar/)).toBeVisible()
  expect(within(dialogo).getByRole('textbox')).toHaveValue('borrar')
})

it('borrar todo, si sale bien, deja la cuenta sin consentimiento', async () => {
  const { usuario, consultas } = abrir('/ajustes')
  await usuario.click(boton('Borrar todo'))
  await usuario.type(await screen.findByRole('textbox'), 'BORRAR{Enter}')
  await waitFor(() => expect(consultas.getQueryData(claves.consentimiento('u1'))).toBe(false))
  expect(escrituras()[0].url).toContain('borrar_mis_datos')
})

it('retirar el consentimiento pide confirmación y no borra nada', async () => {
  const { usuario, consultas } = abrir('/ajustes')
  await usuario.click(boton('Retirar mi consentimiento'))
  expect(await screen.findByRole('alertdialog')).toHaveTextContent('no se borra')
  expect(escrituras()).toHaveLength(0)
  await usuario.click(boton('Retirar'))
  await waitFor(() => expect(consultas.getQueryData(claves.consentimiento('u1'))).toBe(false))
  expect(escrituras().map((p) => p.cuerpo)).toEqual([{ consentimiento_version: null }])
})

it('si la exportación falla a medias, no descarga nada', async () => {
  const descargar = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  pedir.mockImplementation((p) => (p.url.includes('/dias?') ? falla() : undefined))
  const { usuario } = abrir('/ajustes')
  await usuario.click(boton('Exportar mis datos'))
  expect(await screen.findByText(/no se descargó nada/)).toBeInTheDocument()
  expect(descargar).not.toHaveBeenCalled()
  descargar.mockRestore()
})

// ── Objetivos ────────────────────────────────────────────────────────────────

it('los nuevos arrancan de los que valen, desde hoy, y un campo vaciado queda sin objetivo', async () => {
  const { usuario, router } = abrir('/ajustes/objetivos')
  expect(await screen.findByLabelText('Valen desde')).toHaveValue(diaDeHoy())
  await usuario.clear(campo('Calorías (kcal)'))
  await usuario.type(campo('Proteínas (g)'), '61,5')
  await usuario.click(boton('Guardar objetivos'))
  await waitFor(() => expect(router.state.location.pathname).toBe('/ajustes'))
  expect(escrituras()[0].cuerpo).toEqual({
    vigente_desde: diaDeHoy(),
    kcal: null,
    proteinas_g: 61.5,
    carbohidratos_g: null,
    grasas_g: null,
    fibra_g: 22.5,
  })
})

it('con los números ocultos, la página de objetivos tampoco los muestra hasta que se pide', async () => {
  const { usuario } = abrir('/ajustes/objetivos', [
    [claves.preferencias('u1'), { ocultar_numeros: true, consentimiento_en: null }],
    TODO[1],
  ])
  expect(await screen.findByText('Desde el 10/03/2026')).toBeVisible()
  expect(document.body.innerHTML).not.toMatch(/1\.?234|22,5/)
  await usuario.click(boton('Mostrar solo acá'))
  expect(campo('Calorías (kcal)')).toHaveValue('1234')
  expect(screen.getByRole('group', { name: 'Tus objetivos' })).toHaveFocus()
  expect(document.title).toBe('Objetivos · Antojo')
})

it('un cero no es un objetivo: lo dice en el campo y no guarda', async () => {
  const { usuario } = abrir('/ajustes/objetivos')
  await usuario.type(await screen.findByRole('textbox', { name: 'Grasas (g)' }), '0')
  await usuario.click(boton('Guardar objetivos'))
  expect(campo('Grasas (g)')).toHaveAccessibleDescription(/mayor que cero/)
  expect(campo('Grasas (g)')).toHaveFocus()
  expect(escrituras()).toHaveLength(0)
})

it('corregir unos conserva su fecha', async () => {
  const { usuario } = abrir('/ajustes/objetivos')
  await usuario.click(await screen.findByRole('link', { name: 'Corregir los del 10/03/2026' }))
  await waitFor(() => expect(screen.getByLabelText('Valen desde')).toBeDisabled())
  expect(screen.getByLabelText('Valen desde')).toHaveValue('2026-03-10')
  await usuario.type(campo('Grasas (g)'), '50')
  await usuario.click(boton('Guardar objetivos'))
  await waitFor(() => expect(escrituras()).toHaveLength(1))
  expect(escrituras()[0].cuerpo).toMatchObject({ vigente_desde: '2026-03-10', grasas_g: 50 })
})
