import { Pencil, Trash2 } from 'lucide-react'
import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { useConfirmar } from '@/components/dialogo-confirmar'
import { Badge } from '@/components/ui/badge'
import { cardVariants } from '@/components/ui/card'
import { IconButton } from '@/components/ui/icon-button'
import { toast } from '@/components/ui/sonner'
import { useBorrarObjetivo, type Objetivo } from '@/datos/objetivos'
import { cn } from '@/lib/utils'
import { describirObjetivo, escribirFecha } from '@/paginas/ajustes/objetivos'
import { avisarFallo } from '@/paginas/comidas/formulario/fallos'

interface Props {
  objetivos: Objetivo[]
  vigente: Objetivo | null
  ocultarNumeros: boolean
}

/** Todos los que se cargaron, del más nuevo al más viejo. */
export function ListaDeObjetivos({ objetivos, vigente, ocultarNumeros }: Props) {
  const [dialogo, confirmar] = useConfirmar()
  const { mutateAsync: borrarDeLaBase } = useBorrarObjetivo()
  const titulo = useRef<HTMLHeadingElement>(null)

  async function borrar(o: Objetivo) {
    const fecha = escribirFecha(o.vigente_desde)
    try {
      await borrarDeLaBase(o.id)
      toast(`Borraste los objetivos del ${fecha}.`)
      titulo.current?.focus()
    } catch (error) {
      avisarFallo(error, `No se pudieron borrar los del ${fecha}.`, () => void borrar(o))
    }
  }

  async function pedirBorrar(o: Objetivo) {
    const seguir = await confirmar({
      titulo: `¿Borrar los objetivos del ${escribirFecha(o.vigente_desde)}?`,
      descripcion:
        'No se puede deshacer. Para esos días pasan a valer los anteriores, si hay. Lo registrado no cambia.',
      accion: 'Borrar',
      destructivo: true,
    })
    if (seguir) await borrar(o)
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 ref={titulo} tabIndex={-1} className="text-m3-title-md focus-visible:outline-hidden">
        Los que cargaste
      </h2>
      <ul className="flex flex-col gap-3">
        {objetivos.map((o) => {
          const fecha = escribirFecha(o.vigente_desde)
          return (
            <li
              key={o.id}
              className={cn(
                cardVariants({ variant: 'tonal' }),
                'flex items-start gap-1 py-3 pr-2 pl-4'
              )}
            >
              <div className="min-w-0 flex-1 py-2">
                <div className="flex flex-wrap items-center gap-2 text-m3-title-sm">
                  Desde el {fecha}
                  {o.id === vigente?.id ? <Badge variant="secondary">Valen hoy</Badge> : null}
                </div>
                {ocultarNumeros ? null : (
                  <p className="mt-1 text-m3-body-md text-on-surface-variant">
                    {describirObjetivo(o)}
                  </p>
                )}
              </div>
              <IconButton asChild aria-label={`Corregir los del ${fecha}`}>
                <Link to={`/ajustes/objetivos?desde=${o.vigente_desde}`}>
                  <Pencil aria-hidden="true" />
                </Link>
              </IconButton>
              <IconButton
                aria-label={`Borrar los del ${fecha}`}
                onClick={() => void pedirBorrar(o)}
              >
                <Trash2 aria-hidden="true" />
              </IconButton>
            </li>
          )
        })}
      </ul>
      {dialogo}
    </section>
  )
}
