import { Plus } from 'lucide-react'
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { BuscadorDeAlimentos } from '@/components/alimentos/BuscadorDeAlimentos'
import { RenglonDeAlimento } from '@/components/alimentos/RenglonDeAlimento'
import { Button } from '@/components/ui/button'
import type { Alimento } from '@/datos/alimentos'
import { nuevoId } from '@/datos/escritura'
import { MAXIMO_DE_ITEMS } from '@/datos/ia'
import { AlimentoSinEncontrar } from '@/paginas/hoy/escribir/AlimentoSinEncontrar'
import type { Entendido } from '@/paginas/hoy/escribir/entendidos'
import { tomarElFocoSuelto } from '@/paginas/hoy/escribir/tomarElFocoSuelto'
import type { CargaEscrita } from '@/paginas/hoy/escribir/useCargaEscrita'
import { useCrearAlimento } from '@/paginas/hoy/useCrearAlimento'

interface Props {
  carga: CargaEscrita
  ocultarNumeros: boolean
  onRegistrar: () => void
  children: ReactNode
}

/** `null` = uno más, que no estaba en el texto. */
interface Busqueda {
  para: string | null
  texto: string
}

/** Lo que se entendió, para corregirlo. Nada se guarda hasta tocar «Registrar». */
export function LoEntendido({ carga, ocultarNumeros, onRegistrar, children }: Props) {
  const { entendidos, pendientes } = carga
  const titulo = useRef<HTMLHeadingElement>(null)
  const lista = useRef<HTMLUListElement>(null)
  const buscador = useRef<HTMLInputElement>(null)
  /** El último que se eligió: ahí vuelve el foco al cerrarse «Crear alimento». */
  const elegido = useRef(-1)
  const [busqueda, setBusqueda] = useState<Busqueda | null>(null)
  const alimentoNuevo = useCrearAlimento({ agregar: elegir })
  useImperativeHandle(alimentoNuevo.control, () => ({
    volverAlBuscador: () => enfocar(elegido.current),
  }))
  useEffect(() => tomarElFocoSuelto(titulo.current), [])

  const lugarDe = (clave: string | null) => entendidos.findIndex((e) => e.clave === clave)

  function enfocar(lugar: number) {
    const fila = lista.current?.children[lugar]
    if (fila instanceof HTMLElement) fila.focus()
    else titulo.current?.focus()
  }

  function buscar(nueva: Busqueda) {
    flushSync(() => setBusqueda(nueva))
    buscador.current?.focus()
  }

  function elegir(alimento: Alimento) {
    if (!busqueda) return
    const { para } = busqueda
    elegido.current = para === null ? entendidos.length : lugarDe(para)
    flushSync(() => {
      if (para === null) carga.agregar(alimento, nuevoId())
      else carga.cambiarAlimento(para, alimento)
      setBusqueda(null)
    })
    enfocar(elegido.current)
  }

  function quitar(clave: string) {
    const lugar = lugarDe(clave)
    flushSync(() => {
      carga.quitar(clave)
      if (busqueda?.para === clave) setBusqueda(null)
    })
    // El que tomó su lugar o, si era el último, el anterior.
    enfocar(Math.min(lugar, entendidos.length - 2))
  }

  const elBuscador = (
    <div className="flex flex-col gap-1">
      <BuscadorDeAlimentos
        ref={buscador}
        texto={busqueda?.texto ?? ''}
        onTexto={(texto) => setBusqueda((b) => b && { ...b, texto })}
        onElegir={elegir}
        onCrear={alimentoNuevo.crear}
      />
      <Button
        type="button"
        variant="text"
        size="lg"
        className="self-end"
        onClick={() => {
          const lugar = lugarDe(busqueda?.para ?? null)
          flushSync(() => setBusqueda(null))
          enfocar(lugar)
        }}
      >
        Dejar de buscar
      </Button>
    </div>
  )

  function fila(e: Entendido) {
    const { clave, fragmento, renglon } = e
    const buscando = busqueda?.para === clave
    if (!renglon) {
      return (
        <AlimentoSinEncontrar
          key={clave}
          fragmento={fragmento}
          onBuscar={buscando ? null : () => buscar({ para: clave, texto: fragmento ?? '' })}
          onQuitar={() => quitar(clave)}
        >
          {buscando ? elBuscador : null}
        </AlimentoSinEncontrar>
      )
    }
    return (
      <RenglonDeAlimento
        key={clave}
        renglon={renglon}
        ocultarNumeros={ocultarNumeros}
        onEscribir={(texto) => carga.escribirCantidad(clave, texto)}
        onPaso={(sentido) => carga.darPaso(clave, sentido)}
        onMedida={(medida) => carga.elegirMedida(clave, medida)}
        onQuitar={() => quitar(clave)}
        onListo={() => enfocar(lugarDe(clave))}
      >
        {e.aRevisar ? (
          <p className="text-m3-body-md">No quedó claro cuánto fue: revisá la cantidad.</p>
        ) : null}
        {buscando ? (
          elBuscador
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <p className="min-w-32 flex-1 text-m3-body-sm wrap-anywhere text-on-surface-variant">
              {fragmento ? `De «${fragmento}»` : null}
            </p>
            <Button
              type="button"
              variant="text"
              size="lg"
              className="px-4"
              aria-label={`Cambiar ${renglon.alimento.nombre} por otro alimento`}
              onClick={() => buscar({ para: clave, texto: '' })}
            >
              Cambiar
            </Button>
          </div>
        )}
      </RenglonDeAlimento>
    )
  }

  return (
    <>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(evento) => {
          evento.preventDefault()
          onRegistrar()
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <div className="min-w-48 flex-1">
            <h3
              ref={titulo}
              tabIndex={-1}
              className="text-m3-title-md focus-visible:outline-hidden"
            >
              Esto entendimos
            </h3>
            <p role="status" className="text-m3-body-md text-on-surface-variant">
              {pendientes.length > 0
                ? `Todavía no se registró. Falta resolver ${pendientes.length === 1 ? 'uno' : pendientes.length}.`
                : 'Todavía no se registró: revisalo antes.'}
            </p>
          </div>
          <Button
            type="button"
            variant="text"
            size="lg"
            className="-ml-4 px-4"
            onClick={carga.verElTexto}
          >
            Cambiar el texto
          </Button>
        </div>
        {carga.enElTope ? (
          <p className="text-m3-body-md">
            Entran hasta {MAXIMO_DE_ITEMS}: revisá que no falte nada.
          </p>
        ) : null}
        {entendidos.length > 0 ? (
          <ul
            ref={lista}
            aria-label="Lo que se entendió"
            className="@container flex flex-col gap-3"
          >
            {entendidos.map(fila)}
          </ul>
        ) : null}
        {busqueda && busqueda.para === null ? (
          elBuscador
        ) : (
          <Button
            type="button"
            variant="text"
            size="lg"
            className="self-start px-4"
            onClick={() => buscar({ para: null, texto: '' })}
          >
            <Plus aria-hidden="true" />
            Agregar otro alimento
          </Button>
        )}
        {children}
      </form>
      {alimentoNuevo.dialogo}
    </>
  )
}
