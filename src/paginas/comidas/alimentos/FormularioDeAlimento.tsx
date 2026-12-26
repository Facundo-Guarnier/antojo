import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { Campo } from '@/components/campo'
import {
  ETIQUETA_DEL_ESTADO,
  useGuardarAlimento,
  type Alimento,
  type EstadoDelAlimento,
} from '@/datos/alimentos'
import { nuevoId, useCuenta } from '@/datos/escritura'
import { NUTRIENTES } from '@/lib/nutricion'
import {
  alimentoGuardado,
  borradorDesde,
  borradorNuevo,
  convertidoA100g,
  porcionNueva,
  validarAlimento,
  type BorradorDeAlimento,
} from '@/paginas/comidas/alimentos/borradorDeAlimento'
import { PorcionesDelAlimento } from '@/paginas/comidas/alimentos/PorcionesDelAlimento'
import { mensajeAlGuardar } from '@/paginas/comidas/formulario/fallos'
import { GrupoDeOpciones } from '@/paginas/comidas/formulario/GrupoDeOpciones'
import { PieDeFormulario } from '@/paginas/comidas/formulario/PieDeFormulario'
import { useErroresVisibles } from '@/paginas/comidas/formulario/useErroresVisibles'
import { escribirValor, etiquetaConUnidad } from '@/paginas/comidas/nutrientes'

const ESTADOS = (Object.entries(ETIQUETA_DEL_ESTADO) as [EstadoDelAlimento, string][]).map(
  ([valor, etiqueta]) => ({ valor, etiqueta })
)

function Grupo({
  titulo,
  ayuda,
  children,
}: {
  titulo: string
  ayuda?: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-4">
      <div>
        <h2 id={id} className="text-m3-title-md">
          {titulo}
        </h2>
        {ayuda ? <p className="mt-1 text-m3-body-md text-on-surface-variant">{ayuda}</p> : null}
      </div>
      {children}
    </div>
  )
}

interface Props {
  /** El propio que se edita. Sin él, es nuevo. */
  alimento?: Alimento
  /** Para uno nuevo: lo que se había buscado. */
  nombre?: string
  onGuardado: (alimento: Alimento) => void
  onCancelar: () => void
  /** Si hay algo escrito sin guardar: quien lo contiene pregunta antes de cerrarlo. */
  onSucio: (sucio: boolean) => void
}

/**
 * Crea o edita un alimento propio desde la etiqueta del paquete. Sirve en una página o en un diálogo; en un diálogo va
 * fuera de cualquier otro `<form>`, también en el árbol de React.
 */
export function FormularioDeAlimento({ alimento, nombre, onGuardado, onCancelar, onSucio }: Props) {
  const cuenta = useCuenta()
  const guardar = useGuardarAlimento()
  // Uno por formulario abierto: si se corta a mitad, volver a guardar completa el mismo.
  const [id] = useState(() => alimento?.id ?? nuevoId())
  const [inicial] = useState(() => (alimento ? borradorDesde(alimento) : borradorNuevo(nombre)))
  const [borrador, setBorrador] = useState(inicial)
  const { alimento: valido, errores } = validarAlimento(borrador, {
    id,
    sinonimos: alimento?.sinonimos ?? [],
  })
  const { formulario, errorDe, tocar, mostrarTodos } = useErroresVisibles(errores)
  const sucio = JSON.stringify(borrador) !== JSON.stringify(inicial)
  useEffect(() => onSucio(sucio), [sucio, onSucio])

  const cambiar = (cambios: Partial<BorradorDeAlimento>) =>
    setBorrador((actual) => ({ ...actual, ...cambios }))
  const porPorcion = borrador.base === 'porcion'

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (guardar.isPending) return
    if (!valido) {
      mostrarTodos()
      return
    }
    guardar.mutate(valido, { onSuccess: () => onGuardado(alimentoGuardado(valido, cuenta)) })
  }

  return (
    <form ref={formulario} noValidate onSubmit={enviar} className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <Campo
          etiqueta="Nombre"
          autoComplete="off"
          value={borrador.nombre}
          error={errorDe('nombre')}
          onChange={(e) => cambiar({ nombre: e.target.value })}
          onBlur={() => tocar('nombre')}
        />
        <GrupoDeOpciones
          etiqueta="¿Cómo se pesa?"
          valor={borrador.estado}
          opciones={ESTADOS}
          onValor={(estado) => cambiar({ estado })}
        />
        <GrupoDeOpciones
          etiqueta="¿De dónde salen los valores?"
          valor={borrador.origen}
          opciones={[
            { valor: 'etiqueta', etiqueta: 'De la etiqueta' },
            { valor: 'manual', etiqueta: 'De otro lado' },
          ]}
          onValor={(origen) => cambiar({ origen })}
        />
      </div>

      <Grupo
        titulo="Valores"
        ayuda="Todos son opcionales. Un campo vacío queda «sin dato»; poné 0 solo si la etiqueta dice 0."
      >
        <GrupoDeOpciones
          etiqueta="Los números que vas a escribir son"
          valor={borrador.base}
          opciones={[
            { valor: '100g', etiqueta: 'Cada 100 g' },
            { valor: 'porcion', etiqueta: 'Por porción' },
          ]}
          onValor={(base) => cambiar({ base })}
        />
        {porPorcion ? (
          <Campo
            etiqueta="¿Cuántos gramos tiene esa porción?"
            apoyo="Está en la etiqueta. Con ese peso los pasamos a 100 g, que es como se guardan."
            inputMode="decimal"
            autoComplete="off"
            value={borrador.gramosDeLaBase}
            error={errorDe('gramosDeLaBase')}
            onChange={(e) => cambiar({ gramosDeLaBase: e.target.value })}
            onBlur={() => tocar('gramosDeLaBase')}
          />
        ) : null}
        <div className="grid grid-cols-2 items-start gap-x-3 gap-y-4">
          {NUTRIENTES.map((n) => {
            const convertido = convertidoA100g(borrador, n)
            return (
              <Campo
                key={n}
                etiqueta={etiquetaConUnidad(n)}
                placeholder="Sin dato"
                inputMode="decimal"
                autoComplete="off"
                value={borrador.valores[n]}
                error={errorDe(`valores.${n}`)}
                apoyo={
                  convertido === null ? undefined : `${escribirValor(n, convertido)} cada 100 g`
                }
                onChange={(e) => cambiar({ valores: { ...borrador.valores, [n]: e.target.value } })}
                onBlur={() => tocar(`valores.${n}`)}
              />
            )
          })}
        </div>
      </Grupo>

      <Grupo
        titulo="Porciones caseras"
        ayuda="Opcional. Sirven para anotar «1 taza» sin pesar. Sin ninguna, se anota en gramos."
      >
        <PorcionesDelAlimento
          porciones={borrador.porciones}
          predeterminada={borrador.predeterminada}
          errorDe={errorDe}
          onTocar={tocar}
          onAgregar={() => cambiar({ porciones: [...borrador.porciones, porcionNueva(borrador)] })}
          onCambiar={(idPorcion, cambios) =>
            cambiar({
              porciones: borrador.porciones.map((p) =>
                p.id === idPorcion ? { ...p, ...cambios } : p
              ),
            })
          }
          onQuitar={(idPorcion) =>
            cambiar({ porciones: borrador.porciones.filter((p) => p.id !== idPorcion) })
          }
          onPredeterminada={(predeterminada) => cambiar({ predeterminada })}
        />
      </Grupo>

      {alimento ? (
        <p className="text-m3-body-md text-on-surface-variant">
          Lo que ya registraste no cambia. Tus comidas habituales pasan a usar estos valores.
        </p>
      ) : null}

      <PieDeFormulario
        accion={alimento ? 'Guardar cambios' : 'Guardar alimento'}
        guardando={guardar.isPending}
        fallo={guardar.isError ? mensajeAlGuardar(guardar.error) : null}
        onCancelar={onCancelar}
      />
    </form>
  )
}
