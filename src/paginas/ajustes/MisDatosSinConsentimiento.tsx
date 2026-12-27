import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import { useUsoAntojo } from '@/datos/mis-datos'
import { BotonExportar } from '@/paginas/ajustes/BotonExportar'
import { DialogoBorrarTodo } from '@/paginas/ajustes/DialogoBorrarTodo'

const enfocar = (elemento: HTMLElement | null) => elemento?.focus()

/**
 * Para la pantalla de consentimiento: quien lo retiró, o no aceptó un texto nuevo, puede llevarse o borrar lo suyo sin
 * darlo de nuevo. A quien recién llega no se le muestra nada. Fuera del shell no hay `Toaster`: trae el suyo.
 */
export function MisDatosSinConsentimiento() {
  const uso = useUsoAntojo()
  const [borrando, setBorrando] = useState(false)
  const [habia, setHabia] = useState(false)
  // Si no se pudo saber, se ofrecen igual.
  const puedeTener = uso.data ?? uso.isError
  if (puedeTener && !habia) setHabia(true)

  let contenido = null
  if (puedeTener) {
    contenido = (
      <section
        aria-labelledby="mis-datos"
        className="flex flex-col gap-3 border-t border-outline-variant pt-4"
      >
        <div>
          <h2 id="mis-datos" className="text-m3-title-sm">
            Lo que ya cargaste
          </h2>
          <p className="text-m3-body-md text-on-surface-variant">
            Sigue guardado. Podés llevártelo o borrarlo sin dar tu consentimiento. El archivo no va
            cifrado y tiene datos íntimos: guardalo en un lugar tuyo.
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="text" className="text-error" onClick={() => setBorrando(true)}>
            Borrar todo
          </Button>
          <BotonExportar />
        </div>
      </section>
    )
  } else if (habia) {
    contenido = (
      <p
        ref={enfocar}
        role="status"
        tabIndex={-1}
        className="border-t border-outline-variant pt-4 text-m3-body-md focus-visible:outline-hidden"
      >
        Tus datos se borraron.
      </p>
    )
  }
  return (
    <>
      {contenido}
      <DialogoBorrarTodo abierto={borrando && puedeTener} onCerrar={() => setBorrando(false)} />
      <Toaster />
    </>
  )
}
