import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { configurarReporteDeErrores } from '@/errores'

const reportar = vi.fn()

beforeEach(() => {
  reportar.mockReset()
  configurarReporteDeErrores({ nombre: 'falso', reportar })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  configurarReporteDeErrores(null)
  vi.restoreAllMocks()
})

let roto: boolean
function Pantalla() {
  if (roto) throw new Error('nota: cené pizza')
  return <p>contenido sano</p>
}
const montar = () =>
  render(
    <ErrorBoundary nombre="ruta /prueba">
      <Pantalla />
    </ErrorBoundary>
  )

describe('ErrorBoundary', () => {
  it('muestra el aviso, reporta dónde fue y no expone el mensaje', () => {
    roto = true
    montar()
    expect(screen.getByRole('alert')).toHaveTextContent('Algo se rompió en esta pantalla')
    expect(document.body).not.toHaveTextContent('pizza')
    expect(reportar).toHaveBeenCalledWith(
      expect.objectContaining({
        donde: 'ruta /prueba',
        componentes: expect.arrayContaining(['Pantalla']),
      })
    )
    expect(JSON.stringify(reportar.mock.calls)).not.toContain('pizza')
  })

  it('«Reintentar» vuelve a dibujar la pantalla', () => {
    roto = true
    montar()
    roto = false
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(screen.getByText('contenido sano')).toBeVisible()
  })
})
