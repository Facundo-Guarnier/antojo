import { useState } from 'react'
import type { Tanda } from '@/datos/tandas'
import {
  describirTanda,
  escribirCuandoSeCocino,
  escribirPorciones,
  leerPorciones,
  leerPorcionesDe,
  unaPorcion,
} from '@/paginas/cocina/porciones'
import { SelectorDePorciones } from '@/paginas/cocina/SelectorDePorciones'
import { Opciones } from '@/paginas/hoy/Opciones'

interface Props {
  tandas: Tanda[]
  hoy: string
  guardando: string | null
  onSobra: (tanda: Tanda, porciones: number) => void
}

/** Lo cocinado, para registrarlo con un toque: una porción, o las que se elijan antes. */
export function ElegirSobra({ tandas, hoy, guardando, onSobra }: Props) {
  /** `null` mientras no se tocó: una, o lo que quede si es menos. */
  const [texto, setTexto] = useState<string | null>(null)
  const [noAlcanza, setNoAlcanza] = useState<string>()

  function elegir(tanda: Tanda) {
    const leidas =
      texto === null
        ? { valor: unaPorcion(tanda), error: undefined }
        : leerPorcionesDe(tanda, texto)
    if (leidas.error !== undefined) setNoAlcanza(leidas.error)
    else onSobra(tanda, leidas.valor)
  }

  function describir(tanda: Tanda) {
    const partes = [describirTanda(tanda), escribirCuandoSeCocino(tanda.cocinada_el, hoy)]
    const una = unaPorcion(tanda)
    // El selector dice 1: con menos hay que aclararlo.
    if (texto === null && una < 1) partes.push(`Se registra ${escribirPorciones(una)}`)
    return partes.join(' · ')
  }

  return (
    <div className="flex flex-col gap-3">
      <SelectorDePorciones
        etiqueta="Porciones de la heladera"
        texto={texto ?? '1'}
        error={noAlcanza ?? (texto === null ? undefined : leerPorciones(texto, 500).error)}
        onTexto={(t) => {
          setTexto(t)
          setNoAlcanza(undefined)
        }}
      />
      <Opciones
        titulo="En la heladera"
        detalleEntero
        guardando={guardando}
        opciones={tandas.map((t) => ({
          id: t.id,
          nombre: t.nombre,
          detalle: describir(t),
          elegir: () => elegir(t),
        }))}
      />
    </div>
  )
}
