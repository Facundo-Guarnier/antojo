import { test as base, type Locator } from '@playwright/test'
import { borrarCuenta, crearCuenta, type Cuenta } from './cuentas'

interface Apoyo {
  /** Una cuenta propia de la prueba, con acceso y sin datos. Se borra al terminar, también si falla. */
  cuenta: Cuenta
  /** Una segunda cuenta, para probar que una no ve lo de la otra. */
  otraCuenta: Cuenta
  /** Un toque en el teléfono y un clic en el escritorio. */
  tocar: (que: Locator) => Promise<void>
}

async function prestarCuenta(usar: (cuenta: Cuenta) => Promise<void>) {
  const cuenta = await crearCuenta()
  try {
    await usar(cuenta)
  } finally {
    await borrarCuenta(cuenta)
  }
}

export const test = base.extend<Apoyo>({
  // eslint-disable-next-line no-empty-pattern -- Playwright exige desestructurar, aunque no se use nada.
  cuenta: ({}, usar) => prestarCuenta(usar),
  // eslint-disable-next-line no-empty-pattern
  otraCuenta: ({}, usar) => prestarCuenta(usar),
  tocar: ({ hasTouch }, usar) => usar((que) => (hasTouch ? que.tap() : que.click())),
})
export { expect } from '@playwright/test'
