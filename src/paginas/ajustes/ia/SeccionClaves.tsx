import { KeyRound, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { CardSeccion } from '@/components/card-seccion'
import { useConfirmar } from '@/components/dialogo-confirmar'
import { TACTIL } from '@/components/eventos/tactil'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { toast } from '@/components/ui/sonner'
import { PROVEEDORES_IA, useBorrarClaveIA, type ClaveIA, type DatosDelProveedor } from '@/datos/ia'
import { DialogoDeClave } from '@/paginas/ajustes/ia/DialogoDeClave'
import { avisarFallo } from '@/paginas/comidas/formulario/fallos'

export function SeccionClaves({ claves }: { claves: ClaveIA[] }) {
  const titulo = useRef<HTMLHeadingElement>(null)
  const [dialogo, confirmar] = useConfirmar()
  const { mutateAsync: borrarDeLaBase } = useBorrarClaveIA()
  const [editando, setEditando] = useState<{
    proveedor: DatosDelProveedor
    reemplaza: boolean
    origen: HTMLElement
  } | null>(null)

  async function borrar(proveedor: DatosDelProveedor) {
    try {
      await borrarDeLaBase(proveedor.id)
      toast(`Borraste la clave de ${proveedor.nombre}.`)
      // El botón que se tocó se va con la clave.
      titulo.current?.focus()
    } catch (error) {
      avisarFallo(
        error,
        `No se pudo borrar la clave de ${proveedor.nombre}.`,
        () => void borrar(proveedor)
      )
    }
  }

  async function pedirBorrar(proveedor: DatosDelProveedor) {
    const seguir = await confirmar({
      titulo: `¿Borrar la clave de ${proveedor.nombre}?`,
      descripcion: `Se borra de Antojo y sus modelos dejan de andar hasta que cargues otra. En ${proveedor.nombre} sigue existiendo: si ya no la usás, anulala también ahí.`,
      accion: 'Borrar',
      destructivo: true,
    })
    if (seguir) await borrar(proveedor)
  }

  return (
    <CardSeccion
      titulo="Tus claves"
      tituloRef={titulo}
      icono={<KeyRound aria-hidden="true" />}
      descripcion="Alcanza con una. Se guardan cifradas y no se vuelven a mostrar."
    >
      <ul className="flex flex-col gap-2">
        {PROVEEDORES_IA.map((proveedor) => {
          const { id, nombre } = proveedor
          const clave = claves.find((c) => c.proveedor === id)
          return (
            <li
              key={id}
              className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 rounded-sm bg-surface-container-highest px-4 py-3"
            >
              <div className="min-w-32 flex-1">
                <p className="text-m3-body-lg">{nombre}</p>
                <p className="text-m3-body-sm text-on-surface-variant">
                  {clave ? `Termina en ${clave.pista}` : 'Sin clave'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="text"
                  size="lg"
                  className="px-4"
                  aria-label={`${clave ? 'Reemplazar' : 'Cargar'} la clave de ${nombre}`}
                  onClick={(e) =>
                    setEditando({
                      proveedor,
                      reemplaza: clave !== undefined,
                      origen: e.currentTarget,
                    })
                  }
                >
                  {clave ? 'Reemplazar' : 'Cargar'}
                </Button>
                {clave ? (
                  <IconButton
                    className={`relative ${TACTIL}`}
                    aria-label={`Borrar la clave de ${nombre}`}
                    onClick={() => void pedirBorrar(proveedor)}
                  >
                    <Trash2 aria-hidden="true" />
                  </IconButton>
                ) : null}
              </div>
            </li>
          )
        })}
      </ul>
      {editando ? (
        <DialogoDeClave
          key={editando.proveedor.id}
          {...editando}
          onCerrado={() => setEditando(null)}
        />
      ) : null}
      {dialogo}
    </CardSeccion>
  )
}
