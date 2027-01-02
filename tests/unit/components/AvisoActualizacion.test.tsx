import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import AvisoActualizacion from '@/components/sesion/AvisoActualizacion'

const aplicar = vi.fn()
vi.mock('@/hooks/useActualizacionPWA', () => ({
  useActualizacionPWA: () => ({ hayActualizacion: true, aplicar }),
}))

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const pasar = () => act(() => vi.advanceTimersByTimeAsync(3_500))
const aviso = () => screen.queryByRole('alertdialog')

it('sin nada a medias, avisa', async () => {
  render(<AvisoActualizacion />)
  await pasar()
  expect(aviso()).toBeVisible()
})

it('espera mientras hay un campo con el foco, una hoja abierta o algo sin guardar', async () => {
  const { rerender } = render(
    <>
      <input aria-label="Nota" />
      <AvisoActualizacion />
    </>
  )
  screen.getByLabelText('Nota').focus()
  await pasar()
  expect(aviso()).toBeNull()

  const con = (algo: React.ReactNode) =>
    rerender(
      <>
        {algo}
        <AvisoActualizacion />
      </>
    )
  con(<div role="dialog" />)
  await pasar()
  expect(aviso()).toBeNull()

  const frenar = (e: Event) => e.preventDefault()
  window.addEventListener('beforeunload', frenar)
  con(null)
  await pasar()
  expect(aviso()).toBeNull()

  window.removeEventListener('beforeunload', frenar)
  await pasar()
  expect(aviso()).toBeVisible()
})
