import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { crearItem, crearServer, rechazo, sinRed } from './_server'

let { server, base } = crearServer()
const actual = { base }
vi.mock('@/datos/lista/base', async (original) => ({
  ...(await original<typeof import('@/datos/lista/base')>()),
  // `resetModules` no vuelve a armar este módulo: su clase de errores es siempre la primera.
  ErrorDeDatos: (await import('@/datos/cliente')).ErrorDeDatos,
  exigirLaCuenta: (...a: [string]) => actual.base.exigirLaCuenta(...a),
  traerLista: () => actual.base.traerLista(),
  subirCambio: (...a: Parameters<typeof base.subirCambio>) => actual.base.subirCambio(...a),
  armar: (...a: Parameters<typeof base.armar>) => actual.base.armar(...a),
}))

/** Otra carga de la página, u otra pestaña: los módulos de nuevo y el mismo almacenamiento. */
async function abrir(cuenta = 'ana') {
  vi.resetModules()
  const { motorDe } = await import('@/datos/lista/motor')
  const almacen = await import('@/lib/almacen-local')
  const { ErrorDeDatos } =
    (await import('@/datos/lista/base')) as unknown as typeof import('@/datos/cliente')
  const propio =
    <R extends unknown[], T>(hacer: (...a: R) => Promise<T>) =>
    async (...a: R) => {
      try {
        return await hacer(...a)
      } catch (e) {
        const { message, motivo, status, code } = e as InstanceType<typeof ErrorDeDatos>
        throw new ErrorDeDatos(message, { motivo, status, code })
      }
    }
  actual.base = {
    exigirLaCuenta: propio(base.exigirLaCuenta),
    traerLista: propio(base.traerLista),
    subirCambio: propio(base.subirCambio),
    armar: propio(base.armar),
  } as unknown as typeof base
  return { motor: motorDe(cuenta), almacen }
}
type Motor = Awaited<ReturnType<typeof abrir>>['motor']

const IDS = ['a', 'b', 'c', 'd', 'e']
const tachar = (motor: Motor, item: string) =>
  motor.anotar({ tipo: 'tachar', item, en: '2026-03-10T10:00:00Z', gramos: 300 })
const tachados = (motor: Motor) =>
  motor
    .ver()
    .items.filter((i) => i.tachado_en)
    .map((i) => i.id)
const guardadas = () => Object.keys(localStorage).filter((c) => c.startsWith('antojo:lista:'))

beforeEach(() => {
  localStorage.clear()
  ;({ server, base } = crearServer())
  server.items = IDS.map((id) => crearItem(id))
})
afterEach(() => vi.unstubAllGlobals())

describe('sin conexión', () => {
  it('tachar cinco, cerrar la app y volver con red: suben los cinco, en orden y una vez', async () => {
    const { motor } = await abrir()
    await motor.sincronizar()
    server.red = false
    IDS.forEach((id) => tachar(motor, id))
    await motor.sincronizar()
    expect(motor.ver()).toMatchObject({ pendientes: 5, sinRed: true, fallo: 'red' })
    expect(tachados(motor)).toEqual(IDS)

    const { motor: otraVez } = await abrir()
    expect(tachados(otraVez)).toEqual(IDS)
    server.red = true
    await otraVez.sincronizar({ traer: true })
    expect(server.recibidos.map((c) => c.item)).toEqual(IDS)
    expect(otraVez.ver()).toMatchObject({ pendientes: 0, sinRed: false, fallo: null })
    expect(tachados(otraVez)).toEqual(IDS)
    expect(server.items.every((i) => i.tachado_en)).toBe(true)
  })

  it('lo anotado se ve aunque nunca se haya podido traer la lista', async () => {
    server.red = false
    const { motor } = await abrir()
    await motor.sincronizar()
    expect(motor.ver()).toMatchObject({ cargada: false })
    expect(motor.ver().error).toBeTruthy()
    motor.anotar({ tipo: 'agregar', item: 'pan', fila: crearItem('pan', { origen: 'mano' }) })
    expect(motor.ver()).toMatchObject({ cargada: true, pendientes: 1 })
  })

  it('tachar y destachar lo mismo queda como lo último, aunque el reloj se atrase', async () => {
    const { motor } = await abrir()
    await motor.sincronizar()
    server.red = false
    tachar(motor, 'a')
    const reloj = vi.spyOn(Date, 'now').mockReturnValue(1000)
    const { motor: otra } = await abrir()
    otra.anotar({ tipo: 'destachar', item: 'a' })
    reloj.mockRestore()
    server.red = true
    await otra.sincronizar()
    expect(server.recibidos.map((c) => c.tipo)).toEqual(['tachar', 'destachar'])
    expect(server.items[0].tachado_en).toBeNull()
  })
})

describe('cortes', () => {
  it('se corta a mitad de la subida, con uno guardado sin que llegara la respuesta: no pierde ni duplica', async () => {
    const { motor } = await abrir()
    await motor.sincronizar()
    server.red = false
    tachar(motor, 'a')
    motor.anotar({ tipo: 'agregar', item: 'pan', fila: crearItem('pan', { origen: 'mano' }) })
    tachar(motor, 'b')
    await motor.sincronizar()
    server.red = true
    server.alSubir = (cambio, despues) => {
      if (cambio.item === 'pan' && despues) {
        server.red = false
        throw sinRed()
      }
    }
    await motor.sincronizar()
    expect(motor.ver()).toMatchObject({ pendientes: 2, fallo: 'red' })
    expect(tachados(motor)).toEqual(['a', 'b'])

    server.alSubir = null
    server.red = true
    await motor.sincronizar({ traer: true })
    expect(motor.ver().pendientes).toBe(0)
    expect(server.items.filter((i) => i.id === 'pan')).toHaveLength(1)
    expect(motor.ver().items).toEqual(server.items)
  })

  it('nada vuelve atrás: lo tachado mientras se pide la lista no lo tapa la respuesta vieja', async () => {
    const { motor } = await abrir()
    await motor.sincronizar()
    const vistos: boolean[] = []
    motor.suscribir(() => vistos.push(tachados(motor).includes('a')))
    server.alTraer = () => {
      server.alTraer = null
      tachar(motor, 'a')
    }
    await motor.sincronizar({ traer: true })
    expect(vistos.length).toBeGreaterThan(1)
    expect(vistos).not.toContain(false)
    expect(server.items[0].tachado_en).toBeTruthy()
    expect(motor.ver().pendientes).toBe(0)
  })

  it('un ítem que ya no existe no es un error', async () => {
    const { motor } = await abrir()
    await motor.sincronizar()
    server.items = server.items.filter((i) => i.id !== 'a')
    tachar(motor, 'a')
    await motor.sincronizar({ traer: true })
    expect(motor.ver()).toMatchObject({ pendientes: 0, fallo: null })
    expect(motor.ver().items.map((i) => i.id)).toEqual(['b', 'c', 'd', 'e'])
  })
})

it('un rechazo definitivo descarta ese cambio, avisa y deja pasar los demás', async () => {
  const { motor } = await abrir()
  await motor.sincronizar()
  const avisos: (string | null)[] = []
  motor.alRechazar((nombre) => avisos.push(nombre))
  server.alSubir = (cambio) => {
    if (cambio.item === 'b') throw rechazo()
  }
  IDS.slice(0, 3).forEach((id) => tachar(motor, id))
  await motor.sincronizar()
  expect(avisos).toEqual(['b'])
  expect(server.recibidos.map((c) => c.item)).toEqual(['a', 'c'])
  expect(motor.ver()).toMatchObject({ pendientes: 0, fallo: null })
  expect(tachados(motor)).toEqual(['a', 'c'])
})

describe('otra cuenta', () => {
  it('lo de una cuenta no se manda con la sesión de otra, y no se pierde', async () => {
    const { motor } = await abrir('ana')
    await motor.sincronizar()
    server.sesion = 'beto'
    tachar(motor, 'a')
    await motor.sincronizar()
    expect(server.recibidos).toEqual([])
    expect(motor.ver()).toMatchObject({ pendientes: 1, fallo: 'sesion' })

    const { motor: deBeto } = await abrir('beto')
    expect(deBeto.ver()).toMatchObject({ pendientes: 0, cargada: false })
    await deBeto.sincronizar()
    expect(server.recibidos).toEqual([])
  })

  it('borrar la copia con una subida en camino: no se vuelve a guardar nada', async () => {
    const { motor, almacen } = await abrir()
    await motor.sincronizar()
    server.alSubir = () => almacen.borrarCopias()
    tachar(motor, 'a')
    tachar(motor, 'b')
    await motor.sincronizar()
    expect(guardadas()).toEqual([])
    expect(server.recibidos).toHaveLength(1)
    expect(motor.ver()).toMatchObject({ cargada: false, items: [], pendientes: 0 })
  })
})

it('si otra pestaña cerró la sesión, no se vuelve a guardar nada aunque el pase siga andando', async () => {
  const { motor: una } = await abrir()
  await una.sincronizar()
  const { motor: enCamino, almacen: deLaOtra } = await abrir()
  const { almacen } = await abrir()
  server.alTraer = () => {
    almacen.avisarCierre()
    almacen.borrarCopias()
  }
  await enCamino.sincronizar({ traer: true })
  server.alTraer = null
  expect(deLaOtra.sesionCerradaDesdeQueSeAbrio()).toBe(true)
  await una.sincronizar({ traer: true })
  expect(guardadas()).toEqual([])
  // Quien la cerró, y quien abre después, siguen normal.
  expect(almacen.sesionCerradaDesdeQueSeAbrio()).toBe(false)
  const { motor: despues } = await abrir()
  await despues.sincronizar()
  expect(guardadas()).toEqual(['antojo:lista:ana:copia'])
})

describe('rearmar', () => {
  const PEDIDO = { desde: '2026-03-10', hasta: '2026-03-15', nueva: false }

  it('primero sube lo pendiente, y lo tachado mientras tanto también queda', async () => {
    const { motor } = await abrir()
    await motor.sincronizar()
    server.red = false
    tachar(motor, 'a')
    await motor.sincronizar()
    server.red = true
    base.armar.mockImplementationOnce(async () => {
      expect(server.recibidos.map((c) => c.item)).toEqual(['a'])
      tachar(motor, 'b')
      server.items = [...server.items, crearItem('nuevo')]
      return 2
    })
    await motor.rearmar(PEDIDO)
    expect(motor.ver().aOjo).toBe(2)
    expect(motor.ver().items.map((i) => i.id)).toContain('nuevo')
    expect(tachados(motor)).toEqual(['a', 'b'])
    await motor.sincronizar()
    expect(server.recibidos.map((c) => c.item)).toEqual(['a', 'b'])
    expect(tachados(motor)).toEqual(['a', 'b'])
  })

  it('sin red falla y deja la lista y lo pendiente como estaban', async () => {
    const { motor } = await abrir()
    await motor.sincronizar()
    server.red = false
    tachar(motor, 'a')
    await expect(motor.rearmar(PEDIDO)).rejects.toThrow()
    expect(server.pedidos).toEqual([])
    expect(motor.ver()).toMatchObject({ pendientes: 1 })
    expect(tachados(motor)).toEqual(['a'])
  })
})

it('dos pestañas: con Web Locks sube una sola, y lo que queda es lo mismo', async () => {
  let turno: Promise<unknown> = Promise.resolve()
  const locks = {
    request: (_: string, hacer: () => Promise<unknown>) => {
      const mio = turno.then(hacer)
      turno = mio.catch(() => {})
      return mio
    },
  }
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { locks }))
  Object.defineProperty(navigator, 'onLine', { value: true })
  const { motor: una } = await abrir()
  await una.sincronizar()
  server.red = false
  IDS.forEach((id) => tachar(una, id))
  await una.sincronizar()
  const { motor: otra } = await abrir()
  server.red = true
  await Promise.all([una.sincronizar(), otra.sincronizar()])
  expect(server.recibidos.map((c) => c.item)).toEqual(IDS)
  expect(tachados(una)).toEqual(IDS)
  expect(tachados(otra)).toEqual(IDS)
  expect(guardadas()).toEqual(['antojo:lista:ana:copia'])
})
