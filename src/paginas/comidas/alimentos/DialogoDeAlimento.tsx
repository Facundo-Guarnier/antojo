import { useCallback, useRef, useState } from 'react'
import { useClaseVentana } from '@/components/app-shell'
import { useConfirmar } from '@/components/dialogo-confirmar'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Alimento } from '@/datos/alimentos'
import { FormularioDeAlimento } from '@/paginas/comidas/alimentos/FormularioDeAlimento'
import { DESCARTAR } from '@/paginas/comidas/formulario/useAvisoDeCambios'

interface Props {
  abierto: boolean
  /** Lo que se había buscado, para el nombre. */
  nombre: string
  onCerrar: () => void
  /** Ya se guardó. El diálogo se cierra solo. */
  onGuardado: (alimento: Alimento) => void
  /** Al terminar de cerrarse después de guardar: a dónde va el foco. */
  onVolver: () => void
}

/** «Crear alimento» sin salir de la lista que se está armando. Va fuera de cualquier `<form>`. */
export function DialogoDeAlimento({ abierto, nombre, onCerrar, onGuardado, onVolver }: Props) {
  const compacto = useClaseVentana() === 'compacto'
  const [sucio, setSucio] = useState(false)
  const guardado = useRef(false)
  const [dialogo, confirmar] = useConfirmar()

  const cerrar = useCallback(async () => {
    if (sucio && !(await confirmar(DESCARTAR))) return
    onCerrar()
  }, [sucio, confirmar, onCerrar])

  return (
    <>
      <Dialog
        open={abierto}
        onOpenChange={(abrir) => {
          if (!abrir) void cerrar()
        }}
      >
        <DialogContent
          variant={compacto ? 'fullscreen' : 'default'}
          aria-describedby={undefined}
          onCloseAutoFocus={(evento) => {
            if (!guardado.current) return
            guardado.current = false
            evento.preventDefault()
            onVolver()
          }}
        >
          <DialogHeader>
            <DialogTitle>Alimento nuevo</DialogTitle>
          </DialogHeader>
          <FormularioDeAlimento
            nombre={nombre}
            onSucio={setSucio}
            onCancelar={() => void cerrar()}
            onGuardado={(alimento) => {
              guardado.current = true
              onGuardado(alimento)
              onCerrar()
            }}
          />
        </DialogContent>
      </Dialog>
      {dialogo}
    </>
  )
}
