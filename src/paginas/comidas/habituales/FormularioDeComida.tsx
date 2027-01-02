import { useId, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ListaDeAlimentos, type ControlDeLaLista } from '@/components/alimentos/ListaDeAlimentos'
import { renglonesDeIngredientes, type Renglon } from '@/components/alimentos/renglones'
import { useListaDeAlimentos } from '@/components/alimentos/useListaDeAlimentos'
import { escribirCantidad } from '@/components/alimentos/cantidades'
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
import { esReceta, useGuardarComida, type Comida } from '@/datos/comidas'
import { nuevoId } from '@/datos/escritura'
import { MOMENTOS, type Momento } from '@/datos/registros'
import { DialogoDeAlimento } from '@/paginas/comidas/alimentos/DialogoDeAlimento'
import { mensajeAlGuardar } from '@/paginas/comidas/formulario/fallos'
import { nombreObligatorio } from '@/paginas/comidas/formulario/numeros'
import { GrupoDeOpciones } from '@/paginas/comidas/formulario/GrupoDeOpciones'
import { PieDeFormulario } from '@/paginas/comidas/formulario/PieDeFormulario'
import { useAvisoDeCambios } from '@/paginas/comidas/formulario/useAvisoDeCambios'
import { useErroresVisibles } from '@/paginas/comidas/formulario/useErroresVisibles'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'
import { unaPreparacion, unRinde } from '@/paginas/comidas/recetas/camposDeReceta'
import { LISTA } from '@/paginas/comidas/recetas/listas'
import { Preparacion } from '@/paginas/comidas/recetas/Preparacion'
import { QUE_ES_PARCIAL, TotalDeLaReceta } from '@/paginas/comidas/recetas/TotalDeLaReceta'
import { TablaDeNutrientes } from '@/paginas/comidas/TablaDeNutrientes'
import { useOcultarNumeros } from '@/paginas/comidas/useOcultarNumeros'

const CUALQUIERA = 'cualquiera'
const TIPOS = [
  { valor: 'habitual', etiqueta: 'Habitual: una porción' },
  { valor: 'receta', etiqueta: 'Receta: rinde varias' },
] as const
export type TipoDeComida = (typeof TIPOS)[number]['valor']
const NOMBRE = nombreObligatorio(120)

/** Lo que cambia si la persona toca algo, para saber si hay cambios sin guardar. */
const huella = (campos: readonly string[], renglones: Renglon[]) =>
  JSON.stringify([campos, renglones.map((r) => [r.alimento.id, r.medida, r.texto])])

interface Props {
  /** La que se edita. Sin ella, es nueva. */
  comida?: Comida
  /** Qué se crea, si es nueva. */
  tipo?: TipoDeComida
  /** Lo de `useAlimentos`, ya cargado. */
  alimentos: Alimento[]
}

/** Crea o edita una habitual o una receta, y pasa de una a otra sin perder lo cargado. */
export function FormularioDeComida({ comida, tipo: tipoNuevo = 'habitual', alimentos }: Props) {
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
  const [original] = useState(() => ({
    tipo: comida ? (esReceta(comida) ? 'receta' : 'habitual') : tipoNuevo,
    rinde: comida?.rinde ? escribirCantidad(comida.rinde) : '',
    preparacion: comida?.preparacion ?? '',
  }))
  const [tipo, setTipo] = useState<TipoDeComida>(original.tipo)
  const [rinde, setRinde] = useState(original.rinde)
  const [preparacion, setPreparacion] = useState(original.preparacion)
  const receta = tipo === 'receta'
  const lista = useListaDeAlimentos(iniciales)
  const control = useRef<ControlDeLaLista>(null)
  const [creando, setCreando] = useState<{ abierto: boolean; nombre: string }>({
    abierto: false,
    nombre: '',
  })

  const sucio =
    huella([nombre, momento, tipo, rinde, preparacion], lista.renglones) !==
    huella(
      [
        comida?.nombre ?? '',
        comida?.momento ?? CUALQUIERA,
        original.tipo,
        original.rinde,
        original.preparacion,
      ],
      iniciales
    )
  const { dialogo, dejarSalir } = useAvisoDeCambios(sucio || creando.abierto)

  const nombreLeido = NOMBRE.safeParse(nombre)
  const rindeLeido = unRinde.safeParse(rinde)
  const preparacionLeida = unaPreparacion.safeParse(preparacion)
  const errores: Record<string, string> = {}
  if (nombreLeido.error) errores.nombre = nombreLeido.error.issues[0].message
  if (receta && rindeLeido.error) errores.rinde = rindeLeido.error.issues[0].message
  if (preparacionLeida.error) errores.preparacion = preparacionLeida.error.issues[0].message
  if (!lista.ingredientes) {
    errores.alimentos =
      lista.renglones.length === 0
        ? 'Agregá al menos un alimento.'
        : 'Hay una cantidad para corregir en la lista.'
  }
  const { formulario, errorDe, tocar, mostrarTodos } = useErroresVisibles(errores)
  const errorDeAlimentos = errorDe('alimentos')

  /** La receta ya guardada se ve en su pantalla; lo demás, en la lista. */
  const salida = (es: TipoDeComida, guardada: boolean) =>
    es === 'receta' && guardada ? `/comidas/${id}` : LISTA[es]

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (guardar.isPending) return
    const rindeBien = !receta || rindeLeido.success
    if (!nombreLeido.success || !rindeBien || !preparacionLeida.success || !lista.ingredientes) {
      mostrarTodos()
      if (Object.keys(errores).length === 1 && lista.renglones.length === 0)
        control.current?.volverAlBuscador()
      return
    }
    guardar.mutate(
      {
        id,
        nombre: nombreLeido.data,
        momento: momento === CUALQUIERA ? null : momento,
        favorita: comida?.favorita ?? false,
        rinde: receta && rindeLeido.success ? rindeLeido.data : null,
        // También en una habitual: si vuelve a ser receta, sigue estando.
        preparacion: preparacionLeida.data,
        ingredientes: lista.ingredientes,
      },
      {
        onSuccess: () => {
          dejarSalir()
          toast(`Guardaste «${nombreLeido.data}».`)
          void navegar(salida(tipo, true), { replace: true })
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
            className="h-12"
            autoComplete="off"
            value={nombre}
            error={errorDe('nombre')}
            onChange={(e) => setNombre(e.target.value)}
            onBlur={() => tocar('nombre')}
          />
          <div className="grid gap-1.5">
            <Label htmlFor={idMomento}>¿Cuándo la comés?</Label>
            <Select value={momento} onValueChange={(v) => setMomento(v as typeof momento)}>
              <SelectTrigger id={idMomento} className="h-12">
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

        <GrupoDeOpciones etiqueta="Qué es" valor={tipo} opciones={TIPOS} onValor={setTipo} />
        {receta ? (
          <Campo
            etiqueta="Cuántas porciones rinde"
            className="h-12"
            apoyo="Con los ingredientes de abajo, tal como están."
            containerClassName="min-[600px]:max-w-80"
            inputMode="decimal"
            autoComplete="off"
            value={rinde}
            error={errorDe('rinde')}
            onChange={(e) => setRinde(e.target.value)}
            onBlur={() => tocar('rinde')}
          />
        ) : null}

        <div
          role="group"
          aria-labelledby={`${idMomento}-alimentos`}
          className="flex flex-col gap-3"
        >
          <h2 id={`${idMomento}-alimentos`} className="text-m3-title-md">
            {receta ? 'Ingredientes de toda la receta' : 'Alimentos'}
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

        {receta ? (
          <Preparacion
            texto={preparacion}
            error={errorDe('preparacion')}
            onTexto={setPreparacion}
            onBlur={() => tocar('preparacion')}
          />
        ) : null}

        {lista.renglones.length > 0 && !ocultarNumeros && receta ? (
          <TotalDeLaReceta
            totales={lista.totales}
            rinde={rindeLeido.success ? rindeLeido.data : undefined}
          />
        ) : null}
        {lista.renglones.length > 0 && !ocultarNumeros && !receta ? (
          <CardSeccion
            titulo="Total de la comida"
            descripcion={
              Object.values(lista.totales).some((t) => t.parcial) ? QUE_ES_PARCIAL : undefined
            }
          >
            <TablaDeNutrientes valores={lista.totales} />
          </CardSeccion>
        ) : null}

        <PieDeFormulario
          grande
          accion={comida ? 'Guardar cambios' : receta ? 'Guardar receta' : 'Guardar comida'}
          guardando={guardar.isPending}
          fallo={guardar.isError ? mensajeAlGuardar(guardar.error) : null}
          onCancelar={() => void navegar(salida(original.tipo, comida !== undefined))}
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
