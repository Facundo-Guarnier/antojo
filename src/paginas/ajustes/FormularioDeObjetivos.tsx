import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Campo } from '@/components/campo'
import { toast } from '@/components/ui/sonner'
import { useGuardarObjetivo, type Objetivo } from '@/datos/objetivos'
import { diaDeHoy } from '@/lib/dia'
import { NUTRIENTES_CON_OBJETIVO } from '@/lib/nutricion'
import {
  borradorDeObjetivos,
  escribirFecha,
  ESQUEMA_DE_OBJETIVOS,
} from '@/paginas/ajustes/objetivos'
import { mensajeAlGuardar } from '@/paginas/comidas/formulario/fallos'
import { erroresPorCampo } from '@/paginas/comidas/formulario/numeros'
import { PieDeFormulario } from '@/paginas/comidas/formulario/PieDeFormulario'
import { useAvisoDeCambios } from '@/paginas/comidas/formulario/useAvisoDeCambios'
import { useErroresVisibles } from '@/paginas/comidas/formulario/useErroresVisibles'
import { etiquetaConUnidad } from '@/paginas/comidas/nutrientes'

interface Props {
  /** Los que se corrigen: conservan su fecha. Sin ellos, son nuevos. */
  corregidos: Objetivo | null
  /** Los que valen hoy: de ahí arrancan los nuevos. */
  vigente: Objetivo | null
  todos: Objetivo[]
}

export function FormularioDeObjetivos({ corregidos, vigente, todos }: Props) {
  const navegar = useNavigate()
  const guardar = useGuardarObjetivo()
  const [inicial] = useState(() =>
    borradorDeObjetivos(corregidos?.vigente_desde ?? diaDeHoy(), corregidos ?? vigente)
  )
  const [borrador, setBorrador] = useState(inicial)
  const { data, error } = ESQUEMA_DE_OBJETIVOS.safeParse(borrador)
  const { formulario, errorDe, tocar, mostrarTodos } = useErroresVisibles(erroresPorCampo(error))
  const { dialogo, dejarSalir } = useAvisoDeCambios(
    JSON.stringify(borrador) !== JSON.stringify(inicial)
  )
  const reemplaza = !corregidos && todos.some((o) => o.vigente_desde === borrador.vigente_desde)

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (guardar.isPending) return
    if (!data) {
      mostrarTodos()
      return
    }
    guardar.mutate(data, {
      onSuccess: () => {
        dejarSalir()
        toast(`Guardaste los objetivos desde el ${escribirFecha(data.vigente_desde)}.`)
        void navegar('/ajustes', { replace: true })
      },
    })
  }

  return (
    <>
      <form ref={formulario} noValidate onSubmit={enviar} className="flex flex-col gap-6">
        <Campo
          etiqueta="Valen desde"
          type="date"
          containerClassName="max-w-60"
          disabled={corregidos !== null}
          value={borrador.vigente_desde}
          error={errorDe('vigente_desde')}
          apoyo={
            corregidos
              ? 'Para otra fecha, cargá unos nuevos.'
              : reemplaza
                ? 'Ya hay unos que empiezan ese día: al guardar se reemplazan.'
                : 'Los días anteriores conservan los que tenían.'
          }
          onChange={(e) => setBorrador((b) => ({ ...b, vigente_desde: e.target.value }))}
          onBlur={() => tocar('vigente_desde')}
        />
        <div className="grid grid-cols-2 items-start gap-x-3 gap-y-4 min-[600px]:grid-cols-3">
          {NUTRIENTES_CON_OBJETIVO.map((n) => (
            <Campo
              key={n}
              etiqueta={etiquetaConUnidad(n)}
              placeholder="Sin objetivo"
              inputMode="decimal"
              autoComplete="off"
              value={borrador[n]}
              error={errorDe(n)}
              onChange={(e) => setBorrador((b) => ({ ...b, [n]: e.target.value }))}
              onBlur={() => tocar(n)}
            />
          ))}
        </div>
        <PieDeFormulario
          accion="Guardar objetivos"
          guardando={guardar.isPending}
          fallo={guardar.isError ? mensajeAlGuardar(guardar.error) : null}
          onCancelar={() => void navegar('/ajustes')}
        />
      </form>
      {dialogo}
    </>
  )
}
