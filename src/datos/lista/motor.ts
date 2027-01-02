import { nuevoId } from '@/datos/escritura'
import {
  armar,
  causaDelFallo,
  exigirLaCuenta,
  subirCambio,
  traerLista,
  type Causa,
  type Pedido,
} from '@/datos/lista/base'
import {
  aplicar,
  esquemaDeCambio,
  esquemaDeCopia,
  type Cambio,
  type Copia,
  type ItemDeLista,
} from '@/datos/lista/modelo'
import {
  alBorrarCopias,
  borrar,
  claveDeLaCopia,
  clavesQueEmpiezanCon,
  escribir,
  leer,
  prefijoDeCambios,
  sesionCerradaDesdeQueSeAbrio,
} from '@/lib/almacen-local'

const PRIMERA_ESPERA = 15_000
const ULTIMA_ESPERA = 120_000
const VACIA: Copia = { lista: null, items: [], aOjo: null }

export interface VistaDeLaLista extends Copia {
  /** Hay algo para mostrar, aunque sea una lista vacía. */
  cargada: boolean
  /** Por qué no se pudo cargar. Con la lista a la vista va siempre en `fallo`. */
  error: unknown
  /** Cambios que todavía no llegaron a la base. */
  pendientes: number
  /** Por qué falló el último intento de ponerse al día. */
  fallo: Causa | null
  sinRed: boolean
}

interface Anotado {
  clave: string
  cambio: Cambio
}

function leerJson(clave: string): unknown {
  try {
    return JSON.parse(leer(clave) ?? 'null')
  } catch {
    return null
  }
}

/**
 * La lista de compras de una cuenta, con y sin conexión: hay un solo camino. Cada cambio se anota en el dispositivo y después
 * se sube, en orden. Lo que se ve es siempre la última copia de la base con los cambios sin subir hechos encima, así que nada
 * vuelve atrás mientras se sincroniza.
 *
 * Subir, traer y rearmar van de a uno, también entre pestañas: una respuesta pedida antes de un cambio no puede llegar
 * después y taparlo.
 */
function crearMotor(cuenta: string) {
  const claveCopia = claveDeLaCopia(cuenta)
  const prefijo = prefijoDeCambios(cuenta)
  const oyentes = new Set<() => void>()
  const alRechazar = new Set<(nombre: string | null) => void>()
  /** Ya resueltos. Si el navegador no dejara borrarlos, se mandarían sin parar. */
  const resueltos = new Set<string>()

  let copia = leerCopia()
  let fallo: { causa: Causa; error: unknown } | null = null
  /** Cambia al borrarse la copia: lo que estaba en camino ya no se guarda. */
  let generacion = 0
  let faltaTraer = true
  let otraVez = false
  let enCurso: Promise<void> | null = null
  let turno: Promise<unknown> = Promise.resolve()
  let encendidos = 0
  let reloj: ReturnType<typeof setTimeout> | undefined
  let espera = PRIMERA_ESPERA
  let ultimoMomento = 0
  let vista = armarVista()

  // ── Lo guardado en el dispositivo ──────────────────────────────────────────

  function leerCopia(): Copia | null {
    const leida = esquemaDeCopia.safeParse(leerJson(claveCopia))
    return leida.success ? leida.data : null
  }

  function guardarCopia(nueva: Copia) {
    copia = nueva
    // Sin nada adentro no sirve de nada tenerla: al abrir sin señal es mejor decir que no hay conexión.
    if (nueva.lista === null && nueva.items.length === 0) borrar(claveCopia)
    else escribir(claveCopia, JSON.stringify(nueva))
  }

  function leerCambios(): Anotado[] {
    return clavesQueEmpiezanCon(prefijo).flatMap((clave) => {
      if (resueltos.has(clave)) return []
      const leido = esquemaDeCambio.safeParse(leerJson(clave))
      if (leido.success) return [{ clave, cambio: leido.data }]
      borrar(clave)
      return []
    })
  }

  function resolver(clave: string) {
    resueltos.add(clave)
    borrar(clave)
  }

  /** Se ordenan por nombre: la hora adelante, y siempre después del último anotado, aunque el reloj se atrase. */
  function claveNueva(): string {
    const previa = clavesQueEmpiezanCon(prefijo).at(-1)
    const momentoPrevio = previa ? Number(previa.slice(prefijo.length).split('-')[0]) || 0 : 0
    ultimoMomento = Math.max(Date.now(), ultimoMomento + 1, momentoPrevio + 1)
    return `${prefijo}${String(ultimoMomento).padStart(15, '0')}-${nuevoId()}`
  }

  // ── Lo que se ve ───────────────────────────────────────────────────────────

  function armarVista(): VistaDeLaLista {
    const cambios = leerCambios()
    const desde = copia ?? VACIA
    return {
      ...desde,
      items: cambios.reduce<ItemDeLista[]>((items, c) => aplicar(items, c.cambio), desde.items),
      cargada: copia !== null || cambios.length > 0,
      error: fallo?.error ?? null,
      pendientes: cambios.length,
      fallo: fallo?.causa ?? null,
      sinRed: navigator.onLine === false || fallo?.causa === 'red',
    }
  }

  function publicar() {
    vista = armarVista()
    oyentes.forEach((avisar) => avisar())
  }

  // ── Ponerse al día ─────────────────────────────────────────────────────────

  /** De a uno en esta pestaña y, donde el navegador lo permite, entre todas. Sin eso, mandar dos veces da lo mismo. */
  function enTurno<R>(hacer: () => Promise<R>): Promise<R> {
    const mio = turno.then(async (): Promise<R> => {
      // Falta en navegadores viejos y fuera de https.
      const turnos = navigator.locks as LockManager | undefined
      return turnos ? await turnos.request(`antojo:lista:${cuenta}`, hacer) : hacer()
    })
    turno = mio.catch(() => {})
    return mio
  }

  async function subirTodo(sigueVigente: () => boolean) {
    // Se vuelve a leer en cada vuelta: mientras tanto se pudo tachar algo más.
    for (let [primero] = leerCambios(); primero; [primero] = leerCambios()) {
      const { clave, cambio } = primero
      try {
        await subirCambio(cuenta, cambio)
        if (!sigueVigente()) return
        // Otra pestaña pudo traer una más nueva. Primero la copia: si se corta acá, el cambio se repite y da lo mismo.
        const actual = leerCopia() ?? copia ?? VACIA
        guardarCopia({ ...actual, items: aplicar(actual.items, cambio) })
        resolver(clave)
      } catch (error) {
        if (!sigueVigente()) return
        if (causaDelFallo(error) !== 'rechazo') throw error
        const nombre = vista.items.find((i) => i.id === cambio.item)?.nombre ?? null
        resolver(clave)
        // La copia puede estar vieja: por eso la base dijo que no.
        faltaTraer = true
        alRechazar.forEach((avisar) => avisar(nombre))
      }
      publicar()
    }
  }

  async function traer(sigueVigente: () => boolean, aOjo?: number) {
    faltaTraer = false
    try {
      const traida = await traerLista()
      if (!sigueVigente()) return
      const esLaMisma = traida.lista?.armada_en === copia?.lista?.armada_en
      guardarCopia({ ...traida, aOjo: aOjo ?? (esLaMisma ? (copia?.aOjo ?? null) : null) })
    } catch (error) {
      faltaTraer = true
      throw error
    }
  }

  /** Para preguntar después de cada espera si lo que se pidió todavía se puede guardar. */
  function vigencia() {
    const mia = generacion
    return () => generacion === mia && !sesionCerradaDesdeQueSeAbrio()
  }

  async function ciclo() {
    const sigueVigente = vigencia()
    if (!sigueVigente()) return
    try {
      await exigirLaCuenta(cuenta)
      await subirTodo(sigueVigente)
      if (faltaTraer && sigueVigente()) await traer(sigueVigente)
      if (!sigueVigente()) return
      fallo = null
      espera = PRIMERA_ESPERA
    } catch (error) {
      if (!sigueVigente()) return
      fallo = { causa: causaDelFallo(error), error }
    }
    publicar()
  }

  async function ponerseAlDia() {
    while (otraVez) {
      otraVez = false
      await enTurno(ciclo)
    }
    enCurso = null
    programarReintento()
  }

  /** Sube lo pendiente y, con `traer`, pide la lista de nuevo. No tira: el resultado está en la vista. */
  function sincronizar(opciones: { traer?: boolean } = {}): Promise<void> {
    if (opciones.traer) faltaTraer = true
    otraVez = true
    enCurso ??= ponerseAlDia()
    return enCurso
  }

  function programarReintento() {
    clearTimeout(reloj)
    const sirve = fallo?.causa === 'red' || fallo?.causa === 'servidor'
    // Sin red, lo despierta `online`.
    if (!sirve || encendidos === 0 || navigator.onLine === false) return
    if (vista.pendientes === 0 && vista.cargada) return
    reloj = setTimeout(() => void sincronizar(), espera)
    espera = Math.min(espera * 2, ULTIMA_ESPERA)
  }

  /** Arma la lista desde el plan. Antes sube lo pendiente: si no puede, tira y la lista queda como estaba. */
  function rearmar(pedido: Pedido): Promise<void> {
    return enTurno(async () => {
      const sigueVigente = vigencia()
      await exigirLaCuenta(cuenta)
      await subirTodo(sigueVigente)
      if (!sigueVigente()) return
      // Si se pierde la respuesta pudo haberse armado igual: hay que volver a mirar.
      faltaTraer = true
      await traer(sigueVigente, await armar(pedido))
      fallo = null
      publicar()
    })
  }

  // ── Afuera ─────────────────────────────────────────────────────────────────

  function alVolver() {
    if (document.visibilityState === 'visible') void sincronizar({ traer: true })
  }
  const alConectarse = () => void sincronizar({ traer: true })

  function deOtraPestana({ key, newValue }: StorageEvent) {
    if (key?.startsWith(prefijo)) publicar()
    else if (key === claveCopia && newValue !== null) {
      copia = leerCopia() ?? copia
      publicar()
    }
  }

  alBorrarCopias(() => {
    generacion++
    // Lo que ya esperaba su turno la volvería a guardar.
    otraVez = false
    copia = null
    fallo = null
    faltaTraer = true
    publicar()
  })

  return {
    ver: () => vista,
    suscribir(avisar: () => void) {
      oyentes.add(avisar)
      return () => void oyentes.delete(avisar)
    },
    /** Con el nombre de lo que se quiso cambiar, si se sabe. */
    alRechazar(avisar: (nombre: string | null) => void) {
      alRechazar.add(avisar)
      return () => void alRechazar.delete(avisar)
    },
    anotar(cambio: Cambio) {
      escribir(claveNueva(), JSON.stringify(cambio))
      publicar()
      void sincronizar()
    },
    sincronizar,
    rearmar,
    /** Se pone al día ahora, al volver la red y al volver a la pestaña. Devuelve cómo apagarlo. */
    encender() {
      encendidos++
      if (encendidos === 1) {
        window.addEventListener('online', alConectarse)
        window.addEventListener('offline', publicar)
        window.addEventListener('storage', deOtraPestana)
        document.addEventListener('visibilitychange', alVolver)
        // Apagado no se enteró de lo que guardó otra pestaña.
        copia = leerCopia() ?? copia
        publicar()
      }
      if (encendidos === 1 || faltaTraer) void sincronizar({ traer: true })
      return () => {
        encendidos--
        if (encendidos > 0) return
        clearTimeout(reloj)
        window.removeEventListener('online', alConectarse)
        window.removeEventListener('offline', publicar)
        window.removeEventListener('storage', deOtraPestana)
        document.removeEventListener('visibilitychange', alVolver)
      }
    },
  }
}
export type Motor = ReturnType<typeof crearMotor>

const motores = new Map<string, Motor>()

/** Uno por cuenta en toda la página: la pantalla y el que sincroniza de fondo miran lo mismo. */
export function motorDe(cuenta: string): Motor {
  let motor = motores.get(cuenta)
  if (!motor) {
    motor = crearMotor(cuenta)
    motores.set(cuenta, motor)
  }
  return motor
}
