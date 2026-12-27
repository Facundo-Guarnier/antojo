import { MoonStar } from 'lucide-react'
import { useId } from 'react'
import { escribirCantidad } from '@/components/alimentos/cantidades'
import { Campo } from '@/components/campo'
import { CardSeccion } from '@/components/card-seccion'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useDia, useGuardarDia, type CambiosDelDia, type Dia } from '@/datos/dias'
import {
  useGuardarSensacion,
  useSensaciones,
  type GrupoDeSensacion,
  type Sensaciones,
  type ValorDeSensacion,
} from '@/datos/sensaciones'
import { Consulta } from '@/paginas/hoy/Consulta'
import { EscalaDeCinco } from '@/paginas/hoy/EscalaDeCinco'
import { EstadoDeGuardado } from '@/paginas/hoy/EstadoDeGuardado'
import { juntarConsultas } from '@/paginas/hoy/falloDeConsulta'
import { horasDeSueno, leer, unasNotas } from '@/paginas/hoy/formularios'
import { useElegido, useTextoGuardado, type Guardado } from '@/paginas/hoy/useGuardadoSolo'

const SENSACIONES: {
  grupo: GrupoDeSensacion
  titulo: string
  extremos: [string, string]
}[] = [
  { grupo: 'energia', titulo: 'Energía', extremos: ['Muy baja', 'Muy alta'] },
  {
    grupo: 'digestion',
    titulo: 'Digestión',
    extremos: ['Muy pesada', 'Muy liviana'],
  },
  { grupo: 'deseo', titulo: 'Deseo', extremos: ['Muy bajo', 'Muy alto'] },
]

type GuardarDia = (cambios: Omit<CambiosDelDia, 'dia'>) => Promise<void>

function SinGuardar({ estado, onReintentar }: { estado: Guardado; onReintentar: () => void }) {
  if (estado !== 'fallo') return null
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-m3-body-sm text-on-surface-variant">
      No se pudo guardar. Lo que escribiste sigue acá.
      <Button type="button" variant="text" size="sm" onClick={onReintentar}>
        Reintentar
      </Button>
    </p>
  )
}

function HorasDeSueno({ horas, guardarDia }: { horas: number | null; guardarDia: GuardarDia }) {
  const { texto, escribir, guardarYa, error, estado } = useTextoGuardado({
    guardado: horas === null ? '' : escribirCantidad(horas),
    leer: (t) => leer(horasDeSueno, t),
    guardar: (sueno_horas) => guardarDia({ sueno_horas }),
    que: 'las horas de sueño',
  })
  return (
    <div className="relative flex flex-col gap-1.5">
      <div className="absolute top-0 right-0">
        <EstadoDeGuardado estado={estado} />
      </div>
      <Campo
        etiqueta="Horas de sueño"
        apoyo="La noche anterior. Por ejemplo, 7,5."
        error={error}
        inputMode="decimal"
        autoComplete="off"
        value={texto}
        onChange={(e) => escribir(e.target.value)}
        onBlur={guardarYa}
      />
      <SinGuardar estado={estado} onReintentar={guardarYa} />
    </div>
  )
}

function Notas({ notas, guardarDia }: { notas: string | null; guardarDia: GuardarDia }) {
  const id = useId()
  const { texto, escribir, guardarYa, error, estado } = useTextoGuardado({
    guardado: notas ?? '',
    leer: (t) => leer(unasNotas, t),
    guardar: (nuevas) => guardarDia({ notas: nuevas }),
    que: 'las notas',
  })
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <Label htmlFor={id}>Notas</Label>
        <EstadoDeGuardado estado={estado} />
      </div>
      <Textarea
        id={id}
        value={texto}
        aria-invalid={error !== null}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => escribir(e.target.value)}
        onBlur={guardarYa}
      />
      {error ? (
        <p id={`${id}-error`} className="text-m3-body-sm text-error">
          {error}
        </p>
      ) : null}
      <SinGuardar estado={estado} onReintentar={guardarYa} />
    </div>
  )
}

function DiaCompleto({ completo, guardarDia }: { completo: boolean; guardarDia: GuardarDia }) {
  const id = useId()
  const { valor, elegir, estado } = useElegido(
    completo,
    (nuevo) => guardarDia({ completo: nuevo }),
    'el día completo'
  )
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-3">
        <Switch
          id={id}
          checked={valor}
          onCheckedChange={elegir}
          aria-describedby={`${id}-para-que`}
        />
        <Label htmlFor={id}>Día completo</Label>
        <EstadoDeGuardado estado={estado} />
      </div>
      <p id={`${id}-para-que`} className="text-m3-body-sm text-on-surface-variant">
        Marcalo si anotaste todo lo que comiste. Los promedios van a usar solo los días completos,
        para no confundir «no comí» con «no lo anoté». Lo podés cambiar cuando quieras.
      </p>
    </div>
  )
}

function Formulario({ dia, sensaciones }: { dia: Dia; sensaciones: Sensaciones }) {
  const { mutateAsync: guardar } = useGuardarDia()
  const { mutateAsync: guardarSensacion } = useGuardarSensacion()
  const guardarDia: GuardarDia = (cambios) => guardar({ ...cambios, dia: dia.dia })

  return (
    <>
      {SENSACIONES.map(({ grupo, ...escala }) => (
        <EscalaDeCinco
          key={grupo}
          {...escala}
          // Sin nombrarla: el aviso puede verse de pasada.
          que="esa sensación"
          guardado={sensaciones[grupo]}
          guardar={(valor) => guardarSensacion({ dia: dia.dia, grupo, valor })}
        />
      ))}
      <Separator />
      <HorasDeSueno horas={dia.sueno_horas} guardarDia={guardarDia} />
      <EscalaDeCinco
        titulo="Cómo dormiste"
        extremos={['Muy mal', 'Muy bien']}
        guardado={dia.sueno_calidad as ValorDeSensacion | null}
        guardar={(sueno_calidad) => guardarDia({ sueno_calidad })}
        que="cómo dormiste"
      />
      <Notas notas={dia.notas} guardarDia={guardarDia} />
      <Separator />
      <DiaCompleto completo={dia.completo} guardarDia={guardarDia} />
    </>
  )
}

/** Cómo estuvo el día. Va con `key` por día: al cambiar, se guarda lo pendiente en el día en que se escribió. */
export function CierreDelDia({ dia }: { dia: string }) {
  const consulta = juntarConsultas(useDia(dia), useSensaciones(dia))
  return (
    <CardSeccion
      titulo="Cierre del día"
      icono={<MoonStar aria-hidden="true" />}
      descripcion="Todo es opcional y se guarda solo. Tocá de nuevo un número para borrarlo."
    >
      <Consulta
        consulta={consulta}
        siFalla="No pudimos traer el cierre de este día"
        cargando={
          <div className="flex flex-col gap-6">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} aria-hidden="true" className="h-16 w-full" />
            ))}
          </div>
        }
      >
        {([cierre, sensaciones]) => <Formulario dia={cierre} sensaciones={sensaciones} />}
      </Consulta>
    </CardSeccion>
  )
}
