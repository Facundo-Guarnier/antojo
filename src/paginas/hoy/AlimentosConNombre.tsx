import type { Ref } from 'react'
import { ListaDeAlimentos, type ControlDeLaLista } from '@/components/alimentos/ListaDeAlimentos'
import type { ListaEnEdicion } from '@/components/alimentos/useListaDeAlimentos'
import { TotalYNombre } from '@/paginas/hoy/TotalYNombre'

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
  return (
    <>
      <ListaDeAlimentos
        ref={control}
        lista={lista}
        ocultarNumeros={ocultarNumeros}
        onCrearAlimento={onCrearAlimento}
      />
      {lista.renglones.length > 0 || nombre !== '' ? (
        <TotalYNombre
          totales={lista.renglones.length > 0 ? lista.totales : null}
          nombre={nombre}
          errorDelNombre={errorDelNombre}
          onNombre={onNombre}
          ocultarNumeros={ocultarNumeros}
        />
      ) : null}
    </>
  )
}
