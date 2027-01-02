import { useRef, useState } from 'react'
import { redondear } from '@/components/alimentos/cantidades'
import { Campo } from '@/components/campo'
import { EsqueletoLista } from '@/components/esqueleto-lista'
import { toast } from '@/components/ui/sonner'
import type { Comida } from '@/datos/comidas'
import { usePlan } from '@/datos/plan'
import { useBorrarTanda, useCocinar, type Cocinada } from '@/datos/tandas'
import { diaDeHoy, sumarDias } from '@/lib/dia'
import { CuantasVeces, type OpcionDeVeces } from '@/paginas/cocina/CuantasVeces'
import { DIAS_A_MIRAR, lasQueAlcanzan, planeadasDelPlato } from '@/paginas/cocina/planeadasDelPlato'
import { PlaneadasDeLaTanda } from '@/paginas/cocina/PlaneadasDeLaTanda'
import { escribirNumero, escribirPorciones, leerPorciones } from '@/paginas/cocina/porciones'
import { SelectorDePorciones } from '@/paginas/cocina/SelectorDePorciones'
import { avisar } from '@/paginas/hoy/avisos'
import { AvisoConReintento } from '@/paginas/hoy/AvisoConReintento'
import { leerDia } from '@/paginas/hoy/diaDeLaVista'
import { Hoja } from '@/paginas/hoy/Hoja'
import { mensajeDeFallo } from '@/paginas/hoy/mensajeDeFallo'
import { useFalloConReintento } from '@/paginas/hoy/useFalloConReintento'
import { PieDeHoja } from '@/paginas/semana/PieDeHoja'
import { useGuardadoDeHoja } from '@/paginas/semana/useGuardadoDeHoja'

/** Lo que acepta la base. */
const MAXIMO = { veces: 50, porciones: 500 }

interface Props {
  receta: Pick<Comida, 'id' | 'nombre' | 'rinde'>
  /** La planeada desde la que se abrió: sale de esta tanda. */
  desde?: { id: string; dia: string }
  origen: HTMLElement | null
}

/** «Cociné esto»: deja las porciones en la heladera. Nace abierta y se cierra sola. */
export function HojaDeCocinar({ receta, desde, origen }: Props) {
  const { nombre, rinde } = receta
  const [hoy] = useState(() => diaDeHoy())
  const [abierta, setAbierta] = useState(true)
  const [dia, setDia] = useState(hoy)
  const [opcion, setOpcion] = useState<OpcionDeVeces>('1')
  const [otra, setOtra] = useState('')
  const campoDeOtra = useRef<HTMLInputElement>(null)
  /** Vacía no se marca hasta que se intenta guardar. */
  const [faltaOtra, setFaltaOtra] = useState(false)
  /** `null` mientras no se tocó: sigue a la propuesta. */
  const [escritas, setEscritas] = useState<string | null>(null)
  /** Las que se marcaron o desmarcaron a mano. */
  const [tocadas, setTocadas] = useState<ReadonlyMap<string, boolean>>(new Map())
  const { guardando, error, setError, guardar, alCerrar } = useGuardadoDeHoja()
  const { mutateAsync: cocinar } = useCocinar()
  const { mutateAsync: borrar } = useBorrarTanda()

  // La que la abrió puede ser de un día que ya pasó, o de más adelante.
  const dias = [hoy, sumarDias(hoy, DIAS_A_MIRAR - 1), ...(desde ? [desde.dia] : [])].sort()
  const plan = usePlan(dias[0], dias[dias.length - 1])
  const { fallo, reintentando } = useFalloConReintento(plan)

  const veces = leerPorciones(opcion === 'otra' ? otra : opcion, MAXIMO.veces)
  const propuesta = veces.valor === undefined ? null : redondear((rinde ?? 1) * veces.valor)
  const texto = escritas ?? (propuesta === null ? '' : escribirNumero(propuesta))
  const leidas = leerPorciones(texto, MAXIMO.porciones)
  // Sin tocarla vale la cuenta exacta, no la que se muestra con dos decimales.
  const porciones =
    escritas === null && propuesta !== null && !leidas.error ? { valor: propuesta } : leidas
  const diaLeido = leerDia(dia, hoy)

  const planeadas = planeadasDelPlato(plan.data ?? [], receta.id, hoy).filter(
    (p) => p.dia >= hoy || p.id === desde?.id
  )
  const propuestas = lasQueAlcanzan(planeadas, porciones.valor ?? 0, desde?.id)
  const elegidas = new Set(
    planeadas.filter((p) => tocadas.get(p.id) ?? propuestas.has(p.id)).map((p) => p.id)
  )

  function terminar() {
    alCerrar()
    setAbierta(false)
  }

  async function deshacer(id: string) {
    try {
      await borrar(id)
      avisar(`Deshecho: «${nombre}» ya no está en la heladera.`)
    } catch (motivo) {
      toast.error(`No se pudo deshacer. ${mensajeDeFallo(motivo)}`, {
        action: { label: 'Reintentar', onClick: () => void deshacer(id) },
      })
    }
  }

  async function guardarTanda() {
    if (!diaLeido || veces.valor === undefined || porciones.valor === undefined) {
      setError('Revisá lo que está marcado.')
      if (veces.valor === undefined) {
        setFaltaOtra(true)
        campoDeOtra.current?.focus()
      }
      return
    }
    const cocinado = {
      comida_id: receta.id,
      cocinada_el: diaLeido,
      veces: veces.valor,
      porciones: porciones.valor,
      plan_ids: [...elegidas],
    }
    let cocinada: Cocinada | undefined
    const listo = await guardar('cocinar', `No se pudo guardar «${nombre}».`, async () => {
      cocinada = await cocinar(cocinado)
    })
    if (!listo || !cocinada) return
    const { id } = cocinada
    avisar(`En la heladera: ${escribirPorciones(cocinado.porciones)} de «${nombre}».`, {
      action: { label: 'Deshacer', onClick: () => void deshacer(id) },
    })
    terminar()
  }

  return (
    <Hoja
      abierta={abierta}
      hayCambios={() => false}
      onCerrar={terminar}
      origen={origen}
      titulo={`Cociné «${nombre}»`}
    >
      <Campo
        etiqueta="Qué día"
        type="date"
        className="h-12"
        max={hoy}
        value={dia}
        error={diaLeido ? undefined : 'Poné un día que ya haya llegado.'}
        onChange={(e) => {
          setDia(e.target.value)
          setError(null)
        }}
      />
      <CuantasVeces
        opcion={opcion}
        onOpcion={(nueva) => {
          setOpcion(nueva)
          setFaltaOtra(false)
          setEscritas(null)
          setError(null)
        }}
        texto={otra}
        campo={campoDeOtra}
        error={otra !== '' || faltaOtra ? veces.error : undefined}
        onTexto={(t) => {
          setOtra(t)
          setEscritas(null)
          setError(null)
        }}
      />
      <SelectorDePorciones
        etiqueta="Cuántas porciones salieron"
        texto={texto}
        // Vacía porque falta decir cuántas veces: el error está allá.
        error={escritas === null && propuesta === null ? undefined : porciones.error}
        onTexto={(t) => {
          setEscritas(t)
          setError(null)
        }}
      />
      {plan.data ? (
        <PlaneadasDeLaTanda
          planeadas={planeadas}
          hoy={hoy}
          elegidas={elegidas}
          salieron={porciones.valor ?? null}
          onElegir={(id, elegida) => setTocadas((t) => new Map(t).set(id, elegida))}
        />
      ) : fallo ? (
        <AvisoConReintento
          texto="No pudimos ver si ya lo tenías planeado. Podés guardarlo igual."
          reintentando={reintentando}
          onReintentar={() => void plan.refetch()}
          destino={() => null}
        />
      ) : (
        <div aria-busy="true">
          <p role="status" className="sr-only">
            Buscando si ya lo tenías planeado…
          </p>
          <EsqueletoLista filas={1} />
        </div>
      )}
      <PieDeHoja
        error={error}
        // Sin saber qué estaba planeado quedaría suelto y se compraría de nuevo.
        ocupada={guardando !== null || (!plan.data && !fallo)}
        accion={{
          quieta: 'Guardar en la heladera',
          ocupada: guardando === null ? 'Un momento…' : 'Guardando…',
        }}
        onAccion={() => void guardarTanda()}
      />
    </Hoja>
  )
}
