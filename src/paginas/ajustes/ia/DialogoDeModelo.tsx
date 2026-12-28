import { useId, useState, type FormEvent } from 'react'
import { Campo } from '@/components/campo'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ErrorDeDatos } from '@/datos/cliente'
import { PROVEEDORES_IA, useGuardarModeloIA, type ClaveIA, type ModeloIA } from '@/datos/ia'
import { UN_NOMBRE_OPCIONAL, unModelo } from '@/paginas/ajustes/ia/formularios'
import { mensajeAlGuardar } from '@/paginas/comidas/formulario/fallos'
import { PieDeFormulario } from '@/paginas/comidas/formulario/PieDeFormulario'
import { useErroresVisibles } from '@/paginas/comidas/formulario/useErroresVisibles'
import { leer } from '@/paginas/hoy/formularios'

interface Props {
  claves: ClaveIA[]
  modelos: ModeloIA[]
  onAgregado: (id: string) => void
  onCerrado: () => void
  /** Al cerrarse: a dónde va el foco. */
  onFoco: () => void
}

const YA_ESTA = 'Ese modelo ya está en tu lista.'

export function DialogoDeModelo({ claves, modelos, onAgregado, onCerrado, onFoco }: Props) {
  const id = useId()
  const guardar = useGuardarModeloIA()
  // Arranca en uno que ya tenga clave.
  const [proveedor, setProveedor] = useState(
    () => PROVEEDORES_IA.find((p) => claves.some((c) => c.proveedor === p.id)) ?? PROVEEDORES_IA[0]
  )
  const [modelo, setModelo] = useState('')
  const [nombre, setNombre] = useState('')
  const modeloLeido = leer(unModelo(proveedor.id), modelo)
  const nombreLeido = leer(UN_NOMBRE_OPCIONAL, nombre)
  const repetido = modelos.some(
    (m) => m.proveedor === proveedor.id && m.modelo === modeloLeido.valor
  )
  const errorDelModelo = repetido ? YA_ESTA : modeloLeido.error
  const { formulario, errorDe, tocar, mostrarTodos } = useErroresVisibles({
    ...(errorDelModelo ? { modelo: errorDelModelo } : {}),
    ...(nombreLeido.error ? { nombre: nombreLeido.error } : {}),
  })

  const cerrar = () => {
    if (!guardar.isPending) onCerrado()
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (guardar.isPending) return
    if (modeloLeido.valor === undefined || nombreLeido.valor === undefined || repetido) {
      mostrarTodos()
      return
    }
    guardar.mutate(
      { proveedor: proveedor.id, modelo: modeloLeido.valor, nombre: nombreLeido.valor },
      {
        onSuccess: (nuevo) => {
          onAgregado(nuevo)
          onCerrado()
        },
      }
    )
  }

  function fallo(): string | null {
    if (!guardar.error) return null
    return guardar.error instanceof ErrorDeDatos && guardar.error.code === '23505'
      ? YA_ESTA
      : mensajeAlGuardar(guardar.error)
  }

  return (
    <Dialog
      open
      onOpenChange={(abrir) => {
        if (!abrir) cerrar()
      }}
    >
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={(evento) => {
          evento.preventDefault()
          onFoco()
        }}
      >
        <DialogHeader>
          <DialogTitle>Agregar un modelo</DialogTitle>
          <DialogDescription>
            Tiene que poder usar herramientas («tools» o «function calling»). Uno chico y barato
            suele alcanzar.
          </DialogDescription>
        </DialogHeader>
        <form ref={formulario} noValidate onSubmit={enviar} className="flex flex-col gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor={id}>Proveedor</Label>
            <Select
              value={proveedor.id}
              onValueChange={(valor) => {
                const otro = PROVEEDORES_IA.find((p) => p.id === valor)
                if (otro) setProveedor(otro)
              }}
            >
              <SelectTrigger id={id} className="h-12">
                <SelectValue>{proveedor.nombre}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {PROVEEDORES_IA.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Campo
            etiqueta="Id del modelo"
            size="lg"
            apoyo={`Como figura en ${proveedor.nombre}. Por ejemplo, ${proveedor.ejemplo}.`}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={modelo}
            error={errorDe('modelo')}
            onChange={(e) => setModelo(e.target.value)}
            onBlur={() => {
              if (modelo) tocar('modelo')
            }}
          />
          <Campo
            etiqueta="Nombre (opcional)"
            size="lg"
            apoyo="Para reconocerlo en la lista."
            autoComplete="off"
            value={nombre}
            error={errorDe('nombre')}
            onChange={(e) => setNombre(e.target.value)}
          />
          <PieDeFormulario
            grande
            accion="Agregar"
            guardando={guardar.isPending}
            fallo={fallo()}
            onCancelar={cerrar}
          />
        </form>
      </DialogContent>
    </Dialog>
  )
}
