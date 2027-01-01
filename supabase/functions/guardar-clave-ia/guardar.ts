import { cifrarClave } from '../_shared/cifrado.ts'
import { pedidoInvalido } from '../_shared/errores.ts'
import { atender, type Entorno } from '../_shared/pedido.ts'
import { esProveedor } from '../_shared/proveedores-ia.ts'

/** Lo que entra en un encabezado HTTP, sin espacios. Los mismos límites que el formulario de Ajustes. */
const CLAVE = /^[\x21-\x7e]{8,500}$/

export const guardarClaveIA = (req: Request, entorno: Entorno): Promise<Response> =>
  atender('guardar-clave-ia', req, entorno, async ({ sesion, cuerpo }) => {
    const { proveedor } = cuerpo
    if (!esProveedor(proveedor)) throw pedidoInvalido('Ese proveedor no está disponible.')
    const clave = typeof cuerpo.clave === 'string' ? cuerpo.clave.trim() : ''
    if (!CLAVE.test(clave)) {
      throw pedidoInvalido('Eso no parece una clave. Copiala entera, sin espacios.')
    }

    const { dueno } = sesion
    const pista = clave.slice(-4)
    const cifrada = await cifrarClave(clave, { dueno, proveedor }, entorno.claveMaestra)
    await sesion.pedir('claves_ia?on_conflict=dueno,proveedor', {
      metodo: 'POST',
      cuerpo: { dueno, proveedor, cifrada, pista },
      prefiere: 'resolution=merge-duplicates,return=minimal',
    })
    return { proveedor, pista }
  })
