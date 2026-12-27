import { expect, it } from 'vitest'
import { variablesFaltantes } from '@/lib/configuracion'

const conUrl = (url: string | undefined) =>
  variablesFaltantes({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: 'clave' })

it.each([undefined, '', '  ', 'ejemplo.supabase.co', 'https://<project-ref>.supabase.co'])(
  'la URL %o cuenta como faltante',
  (url) => expect(conUrl(url)).toEqual(['VITE_SUPABASE_URL'])
)

it('con las dos puestas no falta nada', () => {
  expect(conUrl('http://127.0.0.1:54321')).toEqual([])
})
