import { Bot } from 'lucide-react'
import { useRef, useState } from 'react'
import { CardSeccion } from '@/components/card-seccion'
import { useConfirmar } from '@/components/dialogo-confirmar'
import { Button } from '@/components/ui/button'
import { RadioGroup } from '@/components/ui/radio-group'
import { toast } from '@/components/ui/sonner'
import {
  nombreDelModelo,
  useBorrarModeloIA,
  useElegirModeloIA,
  type ClaveIA,
  type ModeloIA,
} from '@/datos/ia'
import { DialogoDeModelo } from '@/paginas/ajustes/ia/DialogoDeModelo'
import { FilaDeModelo } from '@/paginas/ajustes/ia/FilaDeModelo'
import { avisarFallo } from '@/paginas/comidas/formulario/fallos'

export function SeccionModelos({ claves, modelos }: { claves: ClaveIA[]; modelos: ModeloIA[] }) {
  const titulo = useRef<HTMLHeadingElement>(null)
  const agregar = useRef<HTMLButtonElement>(null)
  const [agregando, setAgregando] = useState(false)
  const [dialogo, confirmar] = useConfirmar()
  const { mutateAsync: borrarDeLaBase } = useBorrarModeloIA()
  const elegir = useElegirModeloIA()
  // Lo último que se tocó, sin esperar a la base. Si falló, vuelve a lo guardado.
  const tocado = elegir.isError ? undefined : modelos.find((m) => m.id === elegir.variables)
  const elegido = tocado ?? modelos.find((m) => m.predeterminado)

  const usar = (id: string) =>
    elegir.mutate(id, {
      onError: (error) => avisarFallo(error, 'No se pudo cambiar el modelo.', () => usar(id)),
    })

  async function borrar(modelo: ModeloIA) {
    const nombre = nombreDelModelo(modelo)
    try {
      await borrarDeLaBase(modelo.id)
      toast(`Quitaste ${nombre}.`)
      titulo.current?.focus()
    } catch (error) {
      avisarFallo(error, `No se pudo quitar ${nombre}.`, () => void borrar(modelo))
    }
  }

  async function pedirBorrar(modelo: ModeloIA) {
    const seguir = await confirmar({
      titulo: `¿Quitar ${nombreDelModelo(modelo)}?`,
      descripcion:
        modelo.id === elegido?.id
          ? 'Es el que se usa: para seguir cargando por texto vas a tener que elegir otro.'
          : 'Lo podés volver a agregar cuando quieras.',
      accion: 'Quitar',
      destructivo: true,
    })
    if (seguir) await borrar(modelo)
  }

  return (
    <CardSeccion
      titulo="Modelos"
      tituloRef={titulo}
      icono={<Bot aria-hidden="true" />}
      descripcion={
        modelos.length > 0
          ? 'Se usa el que está marcado. Probalo: hace un pedido mínimo con tu clave.'
          : 'Todavía no hay ninguno. Agregá el que quieras usar.'
      }
      acciones={
        <Button ref={agregar} variant="tonal" size="lg" onClick={() => setAgregando(true)}>
          Agregar modelo
        </Button>
      }
    >
      {modelos.length > 0 ? (
        <>
          {elegido ? null : <p className="text-m3-body-md">Elegí cuál usar.</p>}
          <RadioGroup
            aria-label="Modelo que se usa"
            value={elegido?.id ?? ''}
            onValueChange={usar}
            className="gap-2"
          >
            {modelos.map((modelo) => {
              const clave = claves.find((c) => c.proveedor === modelo.proveedor)
              return (
                <FilaDeModelo
                  // Con otra clave, lo que dio la prueba anterior ya no vale: arranca de nuevo.
                  key={`${modelo.id} ${clave?.updated_at}`}
                  modelo={modelo}
                  tieneClave={clave !== undefined}
                  onBorrar={() => void pedirBorrar(modelo)}
                />
              )
            })}
          </RadioGroup>
        </>
      ) : null}
      {agregando ? (
        <DialogoDeModelo
          claves={claves}
          modelos={modelos}
          onAgregado={(id) => {
            // El primero queda elegido: no hay otro que usar.
            if (!elegido) usar(id)
          }}
          onCerrado={() => setAgregando(false)}
          onFoco={() => agregar.current?.focus()}
        />
      ) : null}
      {dialogo}
    </CardSeccion>
  )
}
