import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  conOtraMedida,
  conUnPaso,
  ingredientesDe,
  itemsDe,
  totalesDeRenglones,
  type Renglon,
} from '@/components/alimentos/renglones'
import type { Alimento } from '@/datos/alimentos'
import { nuevoId } from '@/datos/escritura'
import { ErrorDeIA, interpretarComida, MAXIMO_DE_ITEMS } from '@/datos/ia'
import {
  agregadoAMano,
  conOtroAlimento,
  leerEntendidos,
  type Entendido,
} from '@/paginas/hoy/escribir/entendidos'
import { useTextoEscrito } from '@/paginas/hoy/escribir/textoEscrito'

/**
 * Lo que se escribió y lo que se entendió. Lo entendido vive en la hoja, así cambiar de pestaña no lo borra. El texto vive
 * más arriba, para volver de Ajustes sin perderlo: la hoja lo borra al registrar o descartar. Nada de esto pasa por la caché
 * ni por el almacenamiento del navegador.
 */
export function useCargaEscrita() {
  const { texto, escribir: setTexto } = useTextoEscrito()
  const [entendidos, setEntendidos] = useState<Entendido[]>([])
  /** Se ve lo entendido o, si no, el texto. */
  const [revisando, setRevisando] = useState(false)
  const [interpretando, setInterpretando] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [sinNada, setSinNada] = useState(false)
  const [enElTope, setEnElTope] = useState(false)
  const pedido = useRef<AbortController | null>(null)

  const cancelar = useCallback(() => {
    pedido.current?.abort()
    pedido.current = null
    setInterpretando(false)
  }, [])
  useEffect(() => () => pedido.current?.abort(), [])

  /** `true` si hay algo para revisar. */
  async function interpretar(alimentos: readonly Alimento[], modeloId: string): Promise<boolean> {
    // Un segundo toque no manda otro pedido, que se paga.
    if (pedido.current) return false
    const control = new AbortController()
    pedido.current = control
    setInterpretando(true)
    setError(null)
    setSinNada(false)
    try {
      const { items } = await interpretarComida(texto.trim(), modeloId, control.signal)
      if (pedido.current !== control) return false
      setSinNada(items.length === 0)
      if (items.length === 0) return false
      setEnElTope(items.length >= MAXIMO_DE_ITEMS)
      setEntendidos(leerEntendidos(items, alimentos, nuevoId))
      setRevisando(true)
      return true
    } catch (motivo) {
      if (
        pedido.current === control &&
        !(motivo instanceof ErrorDeIA && motivo.code === 'canceled')
      )
        setError(motivo)
      return false
    } finally {
      if (pedido.current === control) {
        pedido.current = null
        setInterpretando(false)
      }
    }
  }

  const acciones = useMemo(() => {
    const cambiar = (clave: string, cambio: (r: Renglon) => Renglon) =>
      setEntendidos((todos) =>
        todos.map((e) =>
          e.clave === clave && e.renglon ? { ...e, renglon: cambio(e.renglon), aRevisar: false } : e
        )
      )
    return {
      escribirCantidad: (clave: string, escrito: string) =>
        cambiar(clave, (r) => ({ ...r, texto: escrito })),
      darPaso: (clave: string, sentido: 1 | -1) =>
        cambiar(clave, (r) => conUnPaso(r, sentido) ?? r),
      elegirMedida: (clave: string, medida: string) =>
        cambiar(clave, (r) => conOtraMedida(r, medida)),
      quitar: (clave: string) => setEntendidos((todos) => todos.filter((e) => e.clave !== clave)),
      cambiarAlimento: (clave: string, alimento: Alimento) =>
        setEntendidos((todos) =>
          todos.map((e) => (e.clave === clave ? conOtroAlimento(e, alimento) : e))
        ),
      agregar: (alimento: Alimento, clave: string) =>
        setEntendidos((todos) => [...todos, agregadoAMano(alimento, clave)]),
    }
  }, [])

  const renglones = useMemo(
    () => entendidos.flatMap((e) => (e.renglon ? [e.renglon] : [])),
    [entendidos]
  )

  return {
    texto,
    escribir: (nuevo: string) => {
      setTexto(nuevo)
      setError(null)
      setSinNada(false)
    },
    interpretar,
    cancelar,
    interpretando,
    error,
    /** Contestó, pero no encontró ninguna comida en el texto. */
    sinNada,
    /** Llegaron tantas cosas como entran: puede faltar alguna. */
    enElTope,
    revisando,
    verElTexto: () => setRevisando(false),
    verLoEntendido: () => setRevisando(true),
    entendidos,
    pendientes: entendidos.filter((e) => !e.renglon),
    renglones,
    items: itemsDe(renglones),
    ingredientes: ingredientesDe(renglones),
    totales: totalesDeRenglones(renglones),
    ...acciones,
  }
}
export type CargaEscrita = ReturnType<typeof useCargaEscrita>
