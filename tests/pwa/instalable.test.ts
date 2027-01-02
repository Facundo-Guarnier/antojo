import { expect, test } from './servicios'

test('el navegador acepta el manifest y los íconos', async ({ page, request }) => {
  await page.goto('/')
  const cdp = await page.context().newCDPSession(page)
  // Lo que opina Chrome, no una copia de sus reglas.
  const { url, errors, data } = await cdp.send('Page.getAppManifest')
  expect(url).toMatch(/\/manifest\.webmanifest$/)
  expect(errors).toEqual([])
  expect((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([])

  const { name, icons } = JSON.parse(data ?? '{}') as {
    name: string
    icons: { src: string; purpose: string }[]
  }
  expect(name).toBe('Antojo')
  expect(icons.map((i) => i.purpose)).toContain('maskable')
  for (const src of [...icons.map((i) => i.src), '/apple-touch-icon.png', '/icono.svg']) {
    const respuesta = await request.get(src)
    expect(respuesta.headers()['content-type'], src).toContain('image/')
  }
})
