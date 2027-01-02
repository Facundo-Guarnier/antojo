// @vitest-environment node
import { existsSync, writeSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  borrarAlimento,
  buscarAlimentos,
  guardarAlimento,
  traerAlimentos,
  type Alimento,
} from '@/datos/alimentos'
import { borrarComida, guardarComida, totalesDeComida, traerComidas } from '@/datos/comidas'
import { consentimientoEnLaBase } from '@/datos/consentimiento'
import { guardarDia, traerDia } from '@/datos/dias'
import { nuevoId, type Intento } from '@/datos/escritura'
import {
  borrarEvento,
  guardarEvento,
  guardarResultado,
  traerEventos,
  type EventoAGuardar,
} from '@/datos/eventos'
import { exportarMisDatos } from '@/datos/mis-datos'
import { borrarObjetivo, guardarObjetivo, objetivoVigente, traerObjetivos } from '@/datos/objetivos'
import {
  borrarDelPlan,
  cambiarPlan,
  copiaDe,
  entradaDesdePlan,
  entradaSinTanda,
  estadoDe,
  fueOtraCosa,
  planear,
  totalesDelPlan,
  traerPlan,
} from '@/datos/plan'
import { guardarPreferencias, traerPreferencias } from '@/datos/preferencias'
import {
  borrarRegistro,
  cambiarRegistro,
  entradaDesdeComida,
  entradaDesdeRegistro,
  reemplazarRegistro,
  registrar,
  totalesDe,
  traerRecientes,
  traerRegistrosDelDia,
} from '@/datos/registros'
import { guardarSensacion, traerSensaciones } from '@/datos/sensaciones'
import { ajustarTanda, borrarTanda, cocinar, traerTandas } from '@/datos/tandas'
import { diaLogico, sumarDias } from '@/lib/dia'
import { parsearInstante } from '@/lib/fechas'
import { aporte } from '@/lib/nutricion'

/**
 * Las funciones de `src/datos` contra la base local compartida, con la cuenta de demo `dev`.
 *
 *   npm run test:integracion
 *
 * Escribe solo en días de 1901 a 1903 y deshace todo: la cuenta es compartida, por eso no llama a `borrarMisDatos`.
 */
const ENTORNO = path.resolve(import.meta.dirname, '../../../../guarnold-id/tools/local/entorno.mjs')

interface Entorno {
  URL_LOCAL: string
  ANON: string
  USUARIOS_DEMO: { dev: { email: string; clave: string } }
}

const { conexion } = vi.hoisted(() => ({ conexion: { cliente: null as unknown } }))
vi.mock('@/lib/supabase', () => ({
  supabase: new Proxy(
    {},
    {
      get(_vacio, nombre) {
        const cliente = conexion.cliente as Record<string | symbol, unknown>
        const valor = cliente[nombre]
        return typeof valor === 'function' ? valor.bind(cliente) : valor
      },
    }
  ),
}))

let entorno: Entorno | null = null
async function porQueNo(): Promise<string | null> {
  if (process.env.INTEGRACION !== '1') return 'falta INTEGRACION=1 (npm run test:integracion)'
  if (!existsSync(ENTORNO)) return 'falta el repo guarnold-id al lado de este'
  entorno = (await import(/* @vite-ignore */ pathToFileURL(ENTORNO).href)) as Entorno
  try {
    await fetch(`${entorno.URL_LOCAL}/auth/v1/health`, { signal: AbortSignal.timeout(5000) })
    return null
  } catch {
    return `la base local no responde en ${entorno.URL_LOCAL}`
  }
}
const motivo = await porQueNo()
if (motivo) writeSync(2, `\nSALTEADO: integración de src/datos. Motivo: ${motivo}\n`)

const BA = 'America/Argentina/Buenos_Aires'
const DIA = '1902-03-10'
const intento = (): Intento => ({ id: nuevoId(), en: new Date() })

describe.skipIf(motivo !== null)(
  `src/datos contra la base local${motivo ? ` (salteado: ${motivo})` : ''}`,
  { timeout: 60_000 },
  () => {
    let c: SupabaseClient<any, 'antojo'> // eslint-disable-line @typescript-eslint/no-explicit-any
    let cuenta: string
    let alimentos: Alimento[]
    let habiaPreferencias: {
      ocultar_numeros: boolean
      consentimiento_version: number | null
    } | null

    /** Lo de esta prueba, también lo que haya dejado una corrida cortada. */
    async function limpiar() {
      for (const tabla of ['registros', 'plan', 'eventos', 'dias', 'sensaciones']) {
        const r = await c.from(tabla).delete().gte('dia', '1901-01-01').lte('dia', '1903-12-31')
        expect(r.error).toBeNull()
      }
      const objetivos = c.from('objetivos').delete()
      const viejos = objetivos.gte('vigente_desde', '1901-01-01').lte('vigente_desde', '1903-12-31')
      expect((await viejos).error).toBeNull()
      expect((await c.from('tandas').delete().like('nombre', 'ZZ prueba%')).error).toBeNull()
      expect((await c.from('comidas').delete().like('nombre', 'ZZ prueba%')).error).toBeNull()
      expect((await c.from('alimentos').delete().like('nombre', 'ZZ prueba%')).error).toBeNull()
    }

    beforeAll(async () => {
      const { URL_LOCAL, ANON, USUARIOS_DEMO } = entorno!
      c = createClient(URL_LOCAL, ANON, {
        db: { schema: 'antojo' },
        auth: { persistSession: false, autoRefreshToken: false },
      })
      conexion.cliente = c
      const { email, clave } = USUARIOS_DEMO.dev
      const { data, error } = await c.auth.signInWithPassword({ email, password: clave })
      expect(error).toBeNull()
      cuenta = data.user!.id
      const previas = await c
        .from('preferencias')
        .select('ocultar_numeros, consentimiento_version')
        .maybeSingle()
      expect(previas.error).toBeNull()
      habiaPreferencias = previas.data
      await limpiar()
      await consentimientoEnLaBase.aceptar()
      alimentos = await traerAlimentos()
    }, 60_000)

    afterAll(async () => {
      if (!cuenta) return
      await limpiar()
      const r = habiaPreferencias
        ? await c.from('preferencias').update(habiaPreferencias).eq('dueno', cuenta)
        : await c.from('preferencias').delete().eq('dueno', cuenta)
      expect(r.error).toBeNull()
    }, 60_000)

    const deCatalogo = (nombre: string) => {
      const alimento = alimentos.find((a) => a.nombre === nombre && a.dueno === null)
      if (!alimento) throw new Error(`Falta «${nombre}» en el catálogo local`)
      return alimento
    }

    it('consentimiento y preferencias', async () => {
      expect(await consentimientoEnLaBase.leer()).toBe(true)
      await guardarPreferencias({ ocultar_numeros: true })
      expect(await traerPreferencias()).toMatchObject({
        ocultar_numeros: true,
        consentimiento_version: 2,
      })
    })

    it('el catálogo trae estado y porciones, y se busca sin acentos', () => {
      const arroces = buscarAlimentos(alimentos, 'arroz')
      expect(new Set(arroces.slice(0, 2).map((a) => a.estado))).toEqual(
        new Set(['crudo', 'cocido'])
      )
      expect(deCatalogo('Huevo duro').porciones[0]).toMatchObject({ nombre: 'unidad', gramos: 50 })
      expect(buscarAlimentos(alimentos, 'platano').map((a) => a.nombre)).toContain('Banana')
    })

    it('registrar, reintentar, leer totales, editar, reemplazar y borrar', async () => {
      const arroz = deCatalogo('Arroz blanco, cocido')
      const huevo = deCatalogo('Huevo duro')
      const entrada = {
        tipo: 'detallado' as const,
        momento: 'cena' as const,
        nombre: 'Arroz con huevo',
        // Las 02:00 del 11 en UTC-3: día lógico 10.
        comido_en: '1902-03-11T05:00:00Z',
        zona: 'Etc/GMT+3',
        items: [
          { alimento_id: arroz.id, gramos: 150, cantidad: 1, porcion_nombre: 'plato' },
          { alimento_id: huevo.id, gramos: 100, cantidad: 2, porcion_nombre: 'unidad' },
        ],
      }
      const primero = intento()
      expect(await registrar(entrada, primero)).toEqual({
        id: primero.id,
        dia: DIA,
        repetido: false,
      })
      expect(await registrar(entrada, primero)).toMatchObject({ repetido: true })

      const [guardado, ...otros] = await traerRegistrosDelDia(DIA)
      expect(otros).toEqual([])
      expect(guardado.items.map((i) => i.nombre)).toEqual([arroz.nombre, huevo.nombre])
      const totales = totalesDe([guardado])
      expect(totales.kcal).toEqual({ valor: 350, parcial: false, sinDato: 0 })
      // La vista previa y lo que guarda la base son la misma cuenta.
      expect(guardado.items[0]).toMatchObject(aporte(arroz, 150))

      await registrar(
        {
          tipo: 'estimacion',
          momento: 'cena',
          nombre: 'Postre afuera',
          tamano: 'chica',
          comido_en: '1902-03-11T05:30:00Z',
          zona: 'Etc/GMT+3',
        },
        intento()
      )
      const conEstimacion = await traerRegistrosDelDia(DIA)
      expect(totalesDe(conEstimacion).kcal).toEqual({ valor: 350, parcial: true, sinDato: 1 })

      await cambiarRegistro({ id: guardado.id, momento: 'colacion' })
      const cambiado = (await traerRegistrosDelDia(DIA)).find((r) => r.id === guardado.id)!
      expect(cambiado).toMatchObject({ momento: 'colacion', nombre: 'Arroz con huevo' })
      expect(cambiado.items).toEqual(guardado.items)

      const corregida = entradaDesdeRegistro(cambiado)
      if (corregida.tipo !== 'detallado') throw new Error('Se esperaba un registro detallado')
      corregida.items[0].gramos = 300
      Object.assign(corregida, { comido_en: cambiado.comido_en, zona: cambiado.zona })
      const segundo = intento()
      expect(await reemplazarRegistro([guardado.id], corregida, segundo)).toMatchObject({
        id: segundo.id,
        repetido: false,
      })
      // Reintento del reemplazo completo: ni duplica ni falla porque el viejo ya no esté.
      expect(await reemplazarRegistro([guardado.id], corregida, segundo)).toMatchObject({
        repetido: true,
      })
      // Con una lista vieja en pantalla: no revive el que ya no está ni agrega otro.
      await expect(reemplazarRegistro([guardado.id], corregida, intento())).rejects.toMatchObject({
        motivo: 'no_existe',
      })
      const trasReemplazar = await traerRegistrosDelDia(DIA)
      expect(trasReemplazar).toHaveLength(2)
      expect(totalesDe(trasReemplazar).kcal.valor).toBe(545)

      expect((await traerRecientes('colacion')).map((r) => r.id)).toContain(segundo.id)

      await borrarRegistro(segundo.id)
      expect((await traerRegistrosDelDia(DIA)).map((r) => r.nombre)).toEqual(['Postre afuera'])
      await expect(borrarRegistro(segundo.id)).rejects.toMatchObject({ motivo: 'no_existe' })
    })

    it('alimento propio y comida habitual', async () => {
      const id = nuevoId()
      const [pote, taza] = [nuevoId(), nuevoId()]
      const { fibra_g: _sinFibra, ...valores } = aporte(deCatalogo('Leche entera'), 100)
      const alimento = {
        ...valores,
        fibra_g: null,
        id,
        nombre: 'ZZ prueba postre',
        sinonimos: ['flancito'],
        estado: 'listo' as const,
        origen: 'etiqueta' as const,
        porciones: [
          { id: pote, nombre: 'pote', gramos: 90, predeterminada: true },
          { id: taza, nombre: 'taza', gramos: 200, predeterminada: false },
        ],
      }
      await guardarAlimento(alimento)
      await guardarAlimento({ ...alimento, porciones: [alimento.porciones[0]] })
      const propio = buscarAlimentos(await traerAlimentos(), 'flancito')[0]
      expect(propio).toMatchObject({ id, dueno: cuenta, fibra_g: null })
      expect(propio.porciones.map((p) => p.id)).toEqual([pote])

      const comidaId = await guardarComida({
        id: nuevoId(),
        nombre: 'ZZ prueba merienda',
        momento: 'merienda',
        favorita: true,
        ingredientes: [
          { alimento_id: id, gramos: 180, cantidad: 2, porcion_id: pote },
          { alimento_id: deCatalogo('Banana').id, gramos: 118 },
        ],
      })
      const comida = (await traerComidas()).find((x) => x.id === comidaId)!
      expect(comida.ingredientes.map((i) => i.porcion?.nombre ?? null)).toEqual(['pote', null])
      const previstos = totalesDeComida(comida)
      expect(previstos.fibra_g.parcial).toBe(true)

      const entrada = entradaDesdeComida(comida, 'merienda')
      const { dia } = await registrar(
        { tipo: 'detallado', ...entrada, comido_en: '1902-05-01T20:00:00Z', zona: 'Etc/GMT+3' },
        intento()
      )
      const registrados = await traerRegistrosDelDia(dia)
      expect(totalesDe(registrados)).toEqual(previstos)
      expect(registrados[0].items[0].porcion_nombre).toBe('pote')

      await expect(borrarAlimento(id)).rejects.toMatchObject({ motivo: 'en_uso' })
      await borrarComida(comidaId)
      await borrarAlimento(id)
      expect(totalesDe(await traerRegistrosDelDia(dia))).toEqual(previstos)
    })

    it('planear, confirmar una sola vez, comer otra cosa y deshacer', async () => {
      const LUNES = '1902-09-01'
      const MARTES = '1902-09-02'
      const comida_id = await guardarComida({
        id: nuevoId(),
        nombre: 'ZZ prueba planeada',
        momento: 'cena',
        favorita: false,
        ingredientes: [{ alimento_id: deCatalogo('Arroz blanco, cocido').id, gramos: 150 }],
      })
      const ids = [nuevoId(), nuevoId(), nuevoId()]
      const anotaciones = [
        { dia: LUNES, momento: 'cena' as const, nombre: 'ZZ prueba planeada', comida_id },
        { dia: LUNES, momento: 'desayuno' as const, nombre: 'Tostadas', kcal: 200 },
        { dia: MARTES, momento: 'almuerzo' as const, nombre: 'Vianda' },
      ]
      await planear(anotaciones, ids)
      // Un reintento con los mismos id no duplica.
      await planear(anotaciones, ids)
      const semana = await traerPlan(LUNES, '1902-09-07')
      expect(semana.map((p) => p.nombre)).toEqual(['Tostadas', 'ZZ prueba planeada', 'Vianda'])
      expect(await traerPlan(MARTES, MARTES)).toHaveLength(1)
      const [tostadas, arroz, vianda] = semana
      expect(arroz.comida?.ingredientes).toHaveLength(1)
      expect(totalesDelPlan([tostadas, arroz]).kcal.valor).toBeGreaterThan(200)

      // Todas o ninguna: con una que no sirve no se guarda la otra.
      await expect(
        planear([anotaciones[2], { ...anotaciones[2], nombre: ' ' }], [nuevoId(), nuevoId()])
      ).rejects.toMatchObject({ motivo: 'dato_invalido' })
      expect(await traerPlan(MARTES, MARTES)).toHaveLength(1)

      const cuando = { comido_en: '1902-09-02T00:00:00Z', zona: 'Etc/GMT+3' }
      const confirmado = intento()
      expect(await registrar({ ...entradaDesdePlan(arroz), ...cuando }, confirmado)).toEqual({
        id: confirmado.id,
        dia: LUNES,
        repetido: false,
      })
      // Desde otro dispositivo, con otro id: devuelve el primero.
      expect(await registrar({ ...entradaDesdePlan(arroz), ...cuando }, intento())).toMatchObject({
        id: confirmado.id,
        repetido: true,
      })
      expect(await traerRegistrosDelDia(LUNES)).toHaveLength(1)

      await cambiarPlan({ id: tostadas.id, salteada: true })
      await registrar(
        {
          tipo: 'estimacion',
          momento: 'desayuno',
          nombre: 'Medialunas',
          plan_id: tostadas.id,
          comido_en: '1902-09-01T12:00:00Z',
          zona: 'Etc/GMT+3',
        },
        intento()
      )
      const [conOtra, conEsa] = await traerPlan(LUNES, LUNES)
      expect(conOtra).toMatchObject({ salteada: false, registro: { nombre: 'Medialunas' } })
      expect([fueOtraCosa(conOtra), fueOtraCosa(conEsa)]).toEqual([true, false])
      expect(estadoDe(conEsa, MARTES)).toBe('comida')

      await borrarRegistro(confirmado.id)
      const sinResponder = (await traerPlan(LUNES, LUNES)).find((p) => p.id === arroz.id)!
      expect(estadoDe(sinResponder, MARTES)).toBe('sin-registrar')

      await cambiarPlan({ id: vianda.id, dia: LUNES, momento: 'merienda' })
      expect(await traerPlan(MARTES, MARTES)).toEqual([])
      await planear([copiaDe(arroz, { dia: MARTES })], [nuevoId()])
      expect((await traerPlan(MARTES, MARTES))[0]).toMatchObject({ comida_id, registro: null })

      // Sin la habitual, lo planeado queda con su nombre.
      await borrarComida(comida_id)
      expect((await traerPlan(MARTES, MARTES))[0]).toMatchObject({
        nombre: 'ZZ prueba planeada',
        comida: null,
      })
      await borrarDelPlan(vianda.id)
      await expect(borrarDelPlan(vianda.id)).rejects.toMatchObject({ motivo: 'no_existe' })
      await expect(cambiarPlan({ id: vianda.id, salteada: true })).rejects.toMatchObject({
        motivo: 'no_existe',
      })
    })

    it('eventos: orden, criterios, cómo salió y borrar', async () => {
      const VIERNES = '1902-10-03'
      const evento = (cambios: Partial<EventoAGuardar> = {}) => ({
        id: nuevoId(),
        dia: VIERNES,
        hora: '21:30',
        tipo: 'cita' as const,
        nombre: null,
        criterios: ['liviano', 'sin ajo'],
        ...cambios,
      })
      const cita = evento()
      await guardarEvento(evento({ hora: '01:00', tipo: 'otro' }))
      await guardarEvento(cita)
      await guardarEvento(cita)
      await guardarEvento(evento({ hora: null, tipo: 'reunion', criterios: [] }))
      const delDia = await traerEventos(VIERNES, VIERNES)
      expect(delDia.map((e) => e.hora)).toEqual([null, '21:30', '01:00'])
      expect(delDia[1]).toMatchObject({ criterios: ['liviano', 'sin ajo'], sin_respuesta: false })

      await guardarResultado({ id: cita.id, encuentro: 4 })
      await guardarResultado({ id: cita.id, comentario: 'inventado' })
      await guardarEvento({ ...cita, yaExiste: true, nombre: 'Otro nombre' })
      const leer = async () => (await traerEventos(VIERNES, VIERNES)).find((e) => e.id === cita.id)
      expect(await leer()).toMatchObject({
        nombre: 'Otro nombre',
        encuentro: 4,
        comentario: 'inventado',
      })
      // Un tipo sin encuentro no lo conserva.
      await guardarEvento({ ...cita, yaExiste: true, tipo: 'reunion' })
      expect(await leer()).toMatchObject({ encuentro: null, comentario: 'inventado' })
      await expect(guardarResultado({ id: cita.id, encuentro: 4 })).rejects.toMatchObject({
        motivo: 'dato_invalido',
      })

      const planeada = nuevoId()
      await planear(
        [{ dia: VIERNES, momento: 'cena', nombre: 'Algo liviano', evento_id: cita.id }],
        [planeada]
      )
      expect((await traerPlan(VIERNES, VIERNES))[0].evento_id).toBe(cita.id)
      const todo = await exportarMisDatos(cuenta)
      expect(todo.eventos.map((e) => e.id)).toContain(cita.id)
      expect(todo.plan).toContainEqual(
        expect.objectContaining({ id: planeada, evento_id: cita.id })
      )

      await borrarEvento(cita.id)
      expect(await leer()).toBeUndefined()
      expect((await traerPlan(VIERNES, VIERNES))[0]).toMatchObject({
        id: planeada,
        evento_id: null,
      })
      await expect(guardarEvento({ ...cita, yaExiste: true })).rejects.toMatchObject({
        motivo: 'no_existe',
      })
      expect(await leer()).toBeUndefined()
    })

    it('día, sensaciones y objetivos', async () => {
      expect(await traerDia(DIA)).toMatchObject({ completo: false, sueno_horas: null })
      await guardarDia({ dia: DIA, sueno_horas: 7.5, notas: 'inventada' })
      await guardarDia({ dia: DIA, completo: true })
      expect(await traerDia(DIA)).toMatchObject({
        completo: true,
        sueno_horas: 7.5,
        notas: 'inventada',
      })

      await guardarSensacion({ dia: DIA, grupo: 'energia', valor: 3 })
      await guardarSensacion({ dia: DIA, grupo: 'energia', valor: 4 })
      await guardarSensacion({ dia: DIA, grupo: 'digestion', valor: 2 })
      await guardarSensacion({ dia: DIA, grupo: 'digestion', valor: null })
      expect(await traerSensaciones(DIA)).toEqual({ energia: 4, digestion: null, deseo: null })

      const metas = { proteinas_g: null, carbohidratos_g: null, grasas_g: null, fibra_g: null }
      await guardarObjetivo({ vigente_desde: '1902-01-01', kcal: 1900, ...metas })
      await guardarObjetivo({ vigente_desde: '1902-06-01', kcal: 2100, ...metas })
      await guardarObjetivo({ vigente_desde: '1902-06-01', kcal: 2200, ...metas })
      const objetivos = await traerObjetivos()
      expect(objetivoVigente(objetivos, DIA)?.kcal).toBe(1900)
      const deJunio = objetivoVigente(objetivos, '1902-06-01')!
      expect(deJunio.kcal).toBe(2200)
      await borrarObjetivo(deJunio.id)
      expect(objetivoVigente(await traerObjetivos(), '1902-06-01')?.kcal).toBe(1900)
    })

    it('recetas y tandas: cocinar, comer, planear, ajustar y quedarse sin porciones', async () => {
      const arroz = deCatalogo('Arroz blanco, cocido')
      const receta = {
        id: nuevoId(),
        nombre: 'ZZ prueba receta',
        momento: null,
        favorita: false,
        rinde: 4,
        preparacion: 'Inventada',
        ingredientes: [{ alimento_id: arroz.id, gramos: 400, cantidad: 4 }],
      }
      await guardarComida(receta)
      const guardada = (await traerComidas()).find((x) => x.id === receta.id)!
      expect(guardada).toMatchObject({ rinde: 4, preparacion: 'Inventada' })
      // Una porción son 100 g.
      const deUna = aporte(arroz, 100).kcal!
      expect(totalesDeComida(guardada).kcal.valor).toBeCloseTo(deUna, 3)

      const plan_id = nuevoId()
      const cena = { dia: DIA, momento: 'cena' as const, nombre: receta.nombre }
      await planear([{ ...cena, comida_id: receta.id, porciones: 2 }], [plan_id])
      const cocinado = {
        id: nuevoId(),
        comida_id: receta.id,
        cocinada_el: DIA,
        veces: 1,
        porciones: 4,
        plan_ids: [plan_id],
      }
      expect(await cocinar(cocinado)).toEqual({ id: cocinado.id, planeadas: 1 })
      // Un reintento no cocina dos veces.
      await cocinar(cocinado)
      const leer = async (hoy = DIA) => (await traerTandas(hoy)).find((t) => t.id === cocinado.id)
      expect(await leer()).toMatchObject({ porciones: 4, quedan: 4, reservadas: 2 })
      expect(await leer(sumarDias(DIA, 1))).toMatchObject({ quedan: 4, reservadas: 0 })

      const planeada = async () => (await traerPlan(DIA, DIA)).find((p) => p.id === plan_id)!
      expect(totalesDelPlan([await planeada()]).kcal.valor).toBeCloseTo(deUna * 2, 2)
      const cuando = { comido_en: '1902-03-10T23:00:00Z', zona: BA }
      const primero = await registrar(
        { ...entradaDesdePlan(await planeada()), ...cuando },
        intento()
      )
      expect(await leer()).toMatchObject({ quedan: 2, reservadas: 0 })

      // Cambiar las porciones las rehace con lo que llevó la tanda.
      const entrada = {
        ...cuando,
        tipo: 'detallado' as const,
        momento: 'cena' as const,
        nombre: receta.nombre,
        tanda_id: cocinado.id,
        porciones: 1,
      }
      const otro = await reemplazarRegistro([primero.id], entrada, intento())
      const registro = (await traerRegistrosDelDia(DIA)).find((r) => r.id === otro.id)!
      expect(registro).toMatchObject({ tanda_id: cocinado.id, tanda_porciones: 1 })
      expect(registro.items[0].gramos).toBe(100)
      expect(await leer()).toMatchObject({ quedan: 3 })

      const previa = { porciones: 4, descartadas: 0 }
      const ajuste = { id: cocinado.id, descartadas: 2, previa }
      await ajustarTanda(ajuste)
      // El mismo pedido otra vez es un reintento; otro, sobre lo que ya no es, pisaría lo anterior.
      await ajustarTanda(ajuste)
      await expect(ajustarTanda({ ...ajuste, descartadas: 1 })).rejects.toMatchObject({
        motivo: 'tanda_cambiada',
      })
      expect(await leer()).toMatchObject({ quedan: 1 })
      await expect(registrar({ ...entrada, porciones: 2 }, intento())).rejects.toMatchObject({
        motivo: 'sin_porciones',
      })
      const suelta = await registrar(
        { ...entradaSinTanda({ ...(await planeada()), id: nuevoId() }), ...cuando, plan_id: null },
        intento()
      )
      const sinDescontar = (await traerRegistrosDelDia(DIA)).find((r) => r.id === suelta.id)!
      expect(sinDescontar).toMatchObject({ tanda_id: null })
      expect(await leer()).toMatchObject({ quedan: 1 })

      await borrarTanda(cocinado.id)
      expect(await leer()).toBeUndefined()
      expect(await planeada()).toMatchObject({ comida_id: receta.id, tanda_id: null })
      expect((await traerRegistrosDelDia(DIA)).map((r) => r.id)).toContain(otro.id)
    })

    it('la exportación pasa de 1000 filas sin perder ni repetir', async () => {
      const filas = Array.from({ length: 402 }, (_, i) => sumarDias('1901-01-01', i)).flatMap(
        (dia) => ['energia', 'digestion', 'deseo'].map((grupo) => ({ dia, grupo, valor: 3 }))
      )
      expect((await c.from('sensaciones').insert(filas)).error).toBeNull()
      const conPorcion = {
        id: nuevoId(),
        nombre: 'ZZ prueba exportada',
        sinonimos: [],
        estado: 'listo' as const,
        origen: 'manual' as const,
        ...aporte(deCatalogo('Banana'), 100),
        porciones: [{ id: nuevoId(), nombre: 'bocha', gramos: 60, predeterminada: true }],
      }
      await guardarAlimento(conPorcion)
      const huevo = deCatalogo('Huevo duro')
      await guardarComida({
        id: nuevoId(),
        nombre: 'ZZ prueba exportada',
        momento: null,
        favorita: false,
        ingredientes: [
          { alimento_id: huevo.id, gramos: 100, cantidad: 2, porcion_id: huevo.porciones[0].id },
        ],
      })
      const todo = await exportarMisDatos(cuenta)
      const { sensaciones, registros, registro_items } = todo
      expect(todo.alimentos.map((a) => a.id)).toContain(conPorcion.id)
      expect(todo.porciones.map((p) => p.id)).toContain(conPorcion.porciones[0].id)
      expect(todo.objetivos.map((o) => o.vigente_desde)).toContain('1902-01-01')
      // La porción es del catálogo, que no va en el archivo: sin su nombre no se entendería.
      expect(todo.ingredientes).toContainEqual(
        expect.objectContaining({ cantidad: 2, porcion: { nombre: 'unidad', gramos: 50 } })
      )
      const mias = sensaciones.filter((s) => s.dia < '1902-03-01')
      expect(mias).toHaveLength(filas.length)
      expect(new Set(sensaciones.map((s) => s.id)).size).toBe(sensaciones.length)
      expect(registros.some((r) => r.nombre === 'Postre afuera')).toBe(true)
      expect(registro_items.some((i) => i.nombre === 'Postre afuera' && i.kcal === null)).toBe(true)
    })

    it('un error de la base llega con su motivo', async () => {
      const entrada = {
        tipo: 'detallado' as const,
        momento: 'cena' as const,
        nombre: 'X',
        comido_en: '1902-03-10T15:00:00Z',
        zona: BA,
      }
      await expect(
        registrar({ ...entrada, items: [{ alimento_id: nuevoId(), gramos: 1 }] }, intento())
      ).rejects.toMatchObject({ motivo: 'alimento_no_disponible' })
      await expect(guardarDia({ dia: DIA, sueno_horas: 30 })).rejects.toMatchObject({
        motivo: 'dato_invalido',
      })
    })

    it('diaLogico da lo mismo que antojo.dia_logico', async () => {
      const zonas = [
        BA,
        'UTC',
        'America/New_York',
        'America/Santiago',
        'Europe/Madrid',
        'Asia/Kolkata',
        'Asia/Tokyo',
        'Australia/Lord_Howe',
        'Pacific/Apia',
        'Etc/GMT+12',
      ]
      // Alrededor de los cambios de hora de 2026 (EE. UU., Europa, Chile, Lord Howe) y del cambio de año.
      const noches = ['2026-03-08', '2026-03-29', '2026-04-05', '2026-09-06', '2026-10-04']
        .concat(['2026-10-25', '2026-11-01', '2027-01-01'])
        .map((dia) => parsearInstante(`${dia}T00:00:00Z`)!.getTime())
      // Cada 6 h 59 min 59 s durante tres días: cae a los dos lados del corte en todas las zonas.
      const instantes = noches.flatMap((n) =>
        Array.from({ length: 10 }, (_, i) => new Date(n - 86_400_000 + i * 25_199_000))
      )
      // Y el segundo exacto del corte de cada zona, con el anterior.
      const casos = zonas.flatMap((zona) => {
        const cortes = instantes.flatMap((instante) => {
          let [antes, despues] = [instante.getTime() - 86_400_000, instante.getTime()]
          const dia = diaLogico(new Date(despues), zona)
          while (despues - antes > 1000) {
            const medio = Math.floor((antes + despues) / 2000) * 1000
            if (diaLogico(new Date(medio), zona) === dia) despues = medio
            else antes = medio
          }
          return [new Date(antes), new Date(despues)]
        })
        return [...instantes, ...cortes].map((instante) => ({ zona, instante }))
      })
      const unicos = [
        ...new Map(casos.map((x) => [`${x.zona} ${x.instante.toISOString()}`, x])).values(),
      ]
      const distintos: string[] = []
      for (let i = 0; i < unicos.length; i += 50) {
        await Promise.all(
          unicos.slice(i, i + 50).map(async ({ zona, instante }) => {
            const p_instante = instante.toISOString()
            const { data, error } = await c.rpc('dia_logico', { p_instante, p_zona: zona })
            expect(error).toBeNull()
            const mio = diaLogico(instante, zona)
            if (data !== mio) distintos.push(`${zona} ${p_instante}: base ${data}, app ${mio}`)
          })
        )
      }
      expect(distintos).toEqual([])
      expect(unicos.length).toBeGreaterThan(1000)
    })
  }
)
