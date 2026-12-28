import type { Page } from '@playwright/test'
import {
  llamarFunction,
  proveedorQueAnda,
  simularProveedor,
  type PedidoAlProveedor,
  type Proveedor,
} from '../../apoyo/functions-de-ia'
import { leerEntorno } from './entorno'

const { URL_LOCAL, ANON } = await leerEntorno()

/**
 * Contesta las edge functions de la página con las de verdad, contra la base local. El proveedor es de mentira, y llamarla
 * otra vez lo cambia. Devuelve lo que se le mandó.
 */
export async function servirFunctionsDeIA(
  page: Page,
  proveedor: Proveedor = proveedorQueAnda
): Promise<PedidoAlProveedor[]> {
  const pedidos = simularProveedor(proveedor)
  await page.unroute('**/functions/v1/*')
  await page.route('**/functions/v1/*', async (ruta) => {
    const pedido = ruta.request()
    const respuesta = await llamarFunction(
      new Request(pedido.url(), {
        method: pedido.method(),
        headers: await pedido.allHeaders().then(sinLasDeHttp2),
        body: pedido.postData(),
      }),
      { url: URL_LOCAL, claveAnonima: ANON }
    )
    await ruta
      .fulfill({
        status: respuesta.status,
        headers: Object.fromEntries(respuesta.headers),
        body: await respuesta.text(),
      })
      // La página ya se fue o canceló.
      .catch(() => null)
  })
  return pedidos
}

const sinLasDeHttp2 = (todas: Record<string, string>) =>
  Object.fromEntries(Object.entries(todas).filter(([nombre]) => !nombre.startsWith(':')))
