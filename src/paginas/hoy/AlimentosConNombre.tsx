import type { Ref } from 'react'
import { escribirKcal } from '@/components/alimentos/cantidades'
import { ListaDeAlimentos, type ControlDeLaLista } from '@/components/alimentos/ListaDeAlimentos'
import type { ListaEnEdicion } from '@/components/alimentos/useListaDeAlimentos'
import { Campo } from '@/components/campo'

interface Props {
  lista: ListaEnEdicion
  /** `control` y `crear` de `useCrearAlimento`. */
  control: Ref<ControlDeLaLista>
  onCrearAlimento: (texto: string) => void
  nombre: string
  errorDelNombre?: string
  onNombre: (nombre: string) => void
  ocultarNumeros: boolean
}

/** El selector de alimentos, la suma y el nombre con el que queda anotado. */
export function AlimentosConNombre({
  lista,
  control,
  onCrearAlimento,
  nombre,
  errorDelNombre,
  onNombre,
  ocultarNumeros,
}: Props) {
  const { valor, parcial } = lista.totales.kcal

  return (
    <>
      <ListaDeAlimentos
        ref={control}
        lista={lista}
        ocultarNumeros={ocultarNumeros}
        onCrearAlimento={onCrearAlimento}
      />
      {lista.renglones.length > 0 || nombre !== '' ? (
        <>
          {ocultarNumeros || lista.renglones.length === 0 ? null : (
            <p className="px-1 text-m3-body-md text-on-surface-variant">
              En total, {escribirKcal(valor)}
              {valor !== null && parcial ? ' (parcial: falta algún dato)' : null}
            </p>
          )}
          <Campo
            etiqueta="Nombre"
            apoyo="Para encontrarla después."
            autoComplete="off"
            value={nombre}
            error={errorDelNombre}
            onChange={(e) => onNombre(e.target.value)}
          />
        </>
      ) : null}
    </>
  )
}
