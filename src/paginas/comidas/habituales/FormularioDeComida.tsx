import { useId, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ListaDeAlimentos, type ControlDeLaLista } from '@/components/alimentos/ListaDeAlimentos'
import { renglonesDeIngredientes, type Renglon } from '@/components/alimentos/renglones'
import { useListaDeAlimentos } from '@/components/alimentos/useListaDeAlimentos'
import { Campo } from '@/components/campo'
import { CardSeccion } from '@/components/card-seccion'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from '@/components/ui/sonner'
import type { Alimento } from '@/datos/alimentos'
import { useGuardarComida, type Comida } from '@/datos/comidas'
import { nuevoId } from '@/datos/escritura'
import { MOMENTOS, type Momento } from '@/datos/registros'
import { DialogoDeAlimento } from '@/paginas/comidas/alimentos/DialogoDeAlimento'
import { mensajeAlGuardar } from '@/paginas/comidas/formulario/fallos'
import { nombreObligatorio } from '@/paginas/comidas/formulario/numeros'
import { PieDeFormulario } from '@/paginas/comidas/formulario/PieDeFormulario'
import { useAvisoDeCambios } from '@/paginas/comidas/formulario/useAvisoDeCambios'
import { useErroresVisibles } from '@/paginas/comidas/formulario/useErroresVisibles'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'
import { TablaDeNutrientes } from '@/paginas/comidas/TablaDeNutrientes'
import { useOcultarNumeros } from '@/paginas/comidas/useOcultarNumeros'

const CUALQUIERA = 'cualquiera'
const LISTA = '/comidas'
const NOMBRE = nombreObligatorio(120)

/** Lo que cambia si la persona toca algo, para saber si hay cambios sin guardar. */
const huella = (nombre: string, momento: string, renglones: Renglon[]) =>
  JSON.stringify([nombre, momento, renglones.map((r) => [r.alimento.id, r.medida, r.texto])])

interface Props {
  /** La que se edita. Sin ella, es nueva. */
  comida?: Comida
  /** Lo de `useAlimentos`, ya cargado. */
  alimentos: Alimento[]
}

/** Crea o edita una comida habitual: nombre, momento y alimentos con sus cantidades. */
export function FormularioDeComida({ comida, alimentos }: Props) {
  const navegar = useNavigate()
  const guardar = useGuardarComida()
  const ocultarNumeros = useOcultarNumeros()
  const idMomento = useId()
  // Uno por formulario abierto: si se pierde la respuesta y se corrige algo, vuelve a guardar la misma comida y no otra.
  const [id] = useState(() => comida?.id ?? nuevoId())
  const [iniciales] = useState(() =>
    comida ? renglonesDeIngredientes(comida.ingredientes, alimentos) : []
  )
  const [nombre, setNombre] = useState(comida?.nombre ?? '')
  const [momento, setMomento] = useState<Momento | typeof CUALQUIERA>(comida?.momento ?? CUALQUIERA)
  const lista = useListaDeAlimentos(iniciales)
  const control = useRef<ControlDeLaLista>(null)
  const [creando, setCreando] = useState<{ abierto: boolean; nombre: string }>({
    abierto: false,
    nombre: '',
  })

  const sucio =
    huella(nombre, momento, lista.renglones) !==
    huella(comida?.nombre ?? '', comida?.momento ?? CUALQUIERA, iniciales)
  const { dialogo, dejarSalir } = useAvisoDeCambios(sucio || creando.abierto)

  const nombreLeido = NOMBRE.safeParse(nombre)
  const errores: Record<string, string> = {}
  if (nombreLeido.error) errores.nombre = nombreLeido.error.issues[0].message
  if (!lista.ingredientes) {
    errores.alimentos =
      lista.renglones.length === 0
        ? 'Agregá al menos un alimento.'
        : 'Hay una cantidad para corregir en la lista.'
  }
  const { formulario, errorDe, tocar, mostrarTodos } = useErroresVisibles(errores)
  const errorDeAlimentos = errorDe('alimentos')

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (guardar.isPending) return
    if (!nombreLeido.success || !lista.ingredientes) {
      mostrarTodos()
      if (nombreLeido.success && lista.renglones.length === 0) control.current?.volverAlBuscador()
      return
    }
    guardar.mutate(
      {
        id,
        nombre: nombreLeido.data,
        momento: momento === CUALQUIERA ? null : momento,
        favorita: comida?.favorita ?? false,
        ingredientes: lista.ingredientes,
      },
      {
        onSuccess: () => {
          dejarSalir()
          toast(`Guardaste «${nombreLeido.data}».`)
          void navegar(LISTA, { replace: true })
        },
      }
    )
  }

  return (
    <>
      <form ref={formulario} noValidate onSubmit={enviar} className="flex flex-col gap-6">
        <div className="grid grid-cols-1 items-start gap-4 min-[600px]:grid-cols-[1fr_16rem]">
          <Campo
            etiqueta="Nombre"
            autoComplete="off"
            value={nombre}
            error={errorDe('nombre')}
            onChange={(e) => setNombre(e.target.value)}
            onBlur={() => tocar('nombre')}
          />
          <div className="grid gap-1.5">
            <Label htmlFor={idMomento}>¿Cuándo la comés?</Label>
            <Select value={momento} onValueChange={(v) => setMomento(v as typeof momento)}>
              <SelectTrigger id={idMomento}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={CUALQUIERA}>En cualquier momento</SelectItem>
                {MOMENTOS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {ETIQUETA_DEL_MOMENTO[m]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div
          role="group"
          aria-labelledby={`${idMomento}-alimentos`}
          className="flex flex-col gap-3"
        >
          <h2 id={`${idMomento}-alimentos`} className="text-m3-title-md">
            Alimentos
          </h2>
          <ListaDeAlimentos
            ref={control}
            lista={lista}
            ocultarNumeros={ocultarNumeros}
            onCrearAlimento={(buscado) => setCreando({ abierto: true, nombre: buscado })}
          />
          {errorDeAlimentos ? (
            <p role="alert" className="text-m3-body-sm text-error">
              {errorDeAlimentos}
            </p>
          ) : null}
        </div>

        {lista.renglones.length > 0 && !ocultarNumeros ? (
          <CardSeccion
            titulo="Total de la comida"
            descripcion={
              Object.values(lista.totales).some((t) => t.parcial)
                ? '«Parcial» es que a algún alimento le falta ese dato: el total real es ese o más.'
                : undefined
            }
          >
            <TablaDeNutrientes valores={lista.totales} />
          </CardSeccion>
        ) : null}

        <PieDeFormulario
          accion={comida ? 'Guardar cambios' : 'Guardar comida'}
          guardando={guardar.isPending}
          fallo={guardar.isError ? mensajeAlGuardar(guardar.error) : null}
          onCancelar={() => void navegar(LISTA)}
        />
      </form>
      <DialogoDeAlimento
        abierto={creando.abierto}
        nombre={creando.nombre}
        onCerrar={() => setCreando((c) => ({ ...c, abierto: false }))}
        onGuardado={lista.agregar}
        onVolver={() => control.current?.volverAlBuscador()}
      />
      {dialogo}
    </>
  )
}
