import { useImperativeHandle, useRef, useState, type Ref } from 'react'
import { BuscadorDeAlimentos } from '@/components/alimentos/BuscadorDeAlimentos'
import { RenglonDeAlimento } from '@/components/alimentos/RenglonDeAlimento'
import type { ListaEnEdicion } from '@/components/alimentos/useListaDeAlimentos'

export interface ControlDeLaLista {
  /** Vacía la búsqueda y deja el foco en el campo. Para cuando se cierra el formulario de «Crear alimento». */
  volverAlBuscador: () => void
}

interface Props {
  /** Lo que devuelve `useListaDeAlimentos`. */
  lista: ListaEnEdicion
  /** `preferencias.ocultar_numeros`. Mientras se carga, `true`. */
  ocultarNumeros: boolean
  /** Abre el formulario. Al guardarlo: `lista.agregar(alimento)` y `volverAlBuscador()`. */
  onCrearAlimento: (texto: string) => void
  ref?: Ref<ControlDeLaLista>
}

/** El buscador y, debajo, lo que se va agregando con su cantidad. El título y el botón de guardar son de la pantalla. */
export function ListaDeAlimentos({ lista, ocultarNumeros, onCrearAlimento, ref }: Props) {
  const [texto, setTexto] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  const renglones = useRef<HTMLUListElement>(null)

  function volverAlBuscador() {
    setTexto('')
    campo.current?.focus()
  }
  useImperativeHandle(ref, () => ({ volverAlBuscador }), [])

  function quitar(clave: string, indice: number) {
    // El botón con el foco desaparece: pasa al renglón de al lado, o al buscador si no queda ninguno.
    const filas = renglones.current?.children
    const vecino = filas?.[indice + 1] ?? filas?.[indice - 1]
    if (vecino instanceof HTMLElement) vecino.focus()
    else campo.current?.focus()
    lista.quitar(clave)
  }

  return (
    <div className="flex flex-col gap-2">
      <BuscadorDeAlimentos
        ref={campo}
        texto={texto}
        onTexto={setTexto}
        aviso={lista.aviso}
        onCrear={onCrearAlimento}
        onElegir={(alimento) => {
          lista.agregar(alimento)
          volverAlBuscador()
        }}
      />
      {lista.renglones.length > 0 ? (
        <ul
          ref={renglones}
          aria-label="Alimentos agregados"
          className="@container flex flex-col gap-3"
        >
          {lista.renglones.map((renglon, indice) => (
            <RenglonDeAlimento
              key={renglon.clave}
              renglon={renglon}
              ocultarNumeros={ocultarNumeros}
              onEscribir={(t) => lista.escribirCantidad(renglon.clave, t)}
              onPaso={(sentido) => lista.darPaso(renglon.clave, sentido)}
              onMedida={(medida) => lista.elegirMedida(renglon.clave, medida)}
              onQuitar={() => quitar(renglon.clave, indice)}
              onListo={volverAlBuscador}
            />
          ))}
        </ul>
      ) : null}
    </div>
  )
}
