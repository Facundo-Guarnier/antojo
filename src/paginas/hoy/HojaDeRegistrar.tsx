import { useRef, useState, type FormEvent } from 'react'
import { useListaDeAlimentos } from '@/components/alimentos/useListaDeAlimentos'
import { useConfirmar } from '@/components/dialogo-confirmar'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import { Tabs, TabsBar, TabsContent } from '@/components/ui/tabs'
import { normalizar } from '@/datos/alimentos'
import { useComidas } from '@/datos/comidas'
import {
  entradaDesdeComida,
  useRegistrarComida,
  useRegistrarEstimacion,
  useRepetirRegistro,
  type Momento,
  type Registrado,
} from '@/datos/registros'
import { diaLogico, zonaDelDispositivo } from '@/lib/dia'
import { AlimentosConNombre } from '@/paginas/hoy/AlimentosConNombre'
import { CamposDeEstimacion } from '@/paginas/hoy/CamposDeEstimacion'
import { ESTIMACION_VACIA, leerEstimacion } from '@/paginas/hoy/estimacion'
import { CamposDeCuando } from '@/paginas/hoy/CamposDeCuando'
import { resolverCuando } from '@/paginas/hoy/cuando'
import { nombrePropuesto } from '@/paginas/hoy/describirRegistro'
import { nombreDelDia } from '@/paginas/hoy/diaDeLaVista'
import { leer, unNombre } from '@/paginas/hoy/formularios'
import { Hoja } from '@/paginas/hoy/Hoja'
import { LoDeSiempre } from '@/paginas/hoy/LoDeSiempre'
import { mensajeDeFallo } from '@/paginas/hoy/mensajeDeFallo'
import { OfrecerHabitual, type Oferta } from '@/paginas/hoy/OfrecerHabitual'
import { useAhora } from '@/paginas/hoy/useAhora'
import { useCrearAlimento } from '@/paginas/hoy/useCrearAlimento'

const PESTANAS = [
  { value: 'siempre', label: 'Lo de siempre' },
  { value: 'alimentos', label: 'Alimentos' },
  { value: 'a-ojo', label: 'A ojo' },
]

interface Props {
  /** El día que se está mirando. */
  dia: string
  hoy: string
  origen: HTMLElement | null
  ocultarNumeros: boolean
  onRegistrado: (registrado: Registrado, nombre: string, momento: Momento) => void
}

/**
 * Registrar lo comido. Nace abierta y se cierra sola: para abrirla otra vez se monta con otra `key`, así cada vez arranca
 * vacía. El día y la hora que se proponen quedan fijos desde que se abre, aunque mientras tanto den las 04:00.
 */
export function HojaDeRegistrar({
  dia: diaAlAbrir,
  hoy,
  origen,
  ocultarNumeros,
  onRegistrado,
}: Props) {
  const [zona] = useState(zonaDelDispositivo)
  const [{ referencia, esHoy, dia }] = useState(() => {
    const referencia = new Date()
    const esHoy = diaAlAbrir === hoy
    // `hoy` puede venir atrasado unos segundos.
    return { referencia, esHoy, dia: esHoy ? diaLogico(referencia, zona) : diaAlAbrir }
  })
  const ahora = useAhora()
  const [abierta, setAbierta] = useState(true)
  const [pestana, setPestana] = useState('siempre')
  const [momento, setMomento] = useState<Momento | null>(null)
  const [hora, setHora] = useState<string | null>(null)
  const lista = useListaDeAlimentos()
  const alimentoNuevo = useCrearAlimento(lista)
  const [nombre, setNombre] = useState<string | null>(null)
  const [estimacion, setEstimacion] = useState(ESTIMACION_VACIA)
  const [mostrarErrores, setMostrarErrores] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Ya se registró. El aviso con «Deshacer» espera a que se cierre la hoja: antes no se podría tocar. */
  const [ofrecida, setOfrecida] = useState<{ oferta: Oferta; avisar: () => void } | null>(null)
  const [guardando, setGuardando] = useState<string | null>(null)
  /** Se cierra con el primer toque y solo lo abre un error: un segundo toque no registra dos veces. */
  const candado = useRef(false)
  const [dialogo, confirmar] = useConfirmar()

  const comidas = useComidas()
  const { mutateAsync: registrarComida } = useRegistrarComida()
  const { mutateAsync: registrarEstimacion } = useRegistrarEstimacion()
  const { mutateAsync: repetir } = useRepetirRegistro()

  const cuando = resolverCuando({ dia, zona, esHoy, referencia, ahora, momento, hora })
  const propuesto = nombrePropuesto(lista.renglones.map((r) => r.alimento.nombre))
  const nombreDeLaLista = nombre ?? propuesto
  const hayAlgoCargado =
    alimentoNuevo.abierto ||
    lista.renglones.length > 0 ||
    estimacion.nombre.trim() !== '' ||
    estimacion.kcal !== ''

  async function cerrar() {
    if (ofrecida) {
      ofrecida.avisar()
    } else if (hayAlgoCargado && !candado.current) {
      const descartar = await confirmar({
        titulo: '¿Salir sin registrar?',
        descripcion: 'Se pierde lo que cargaste en esta hoja.',
        accion: 'Salir sin registrar',
        cancelar: 'Seguir cargando',
      })
      if (!descartar) return
    }
    setAbierta(false)
  }

  async function registrar(
    que: string,
    clave: string,
    escribir: (cuando: { comido_en?: string; zona: string }) => Promise<Registrado>,
    ofrecer: Oferta | null = null
  ) {
    if (candado.current) return
    if (cuando.error) {
      setError('Revisá la hora antes de registrar.')
      return
    }
    candado.current = true
    setError(null)
    setGuardando(clave)
    try {
      const registrado = await escribir({ comido_en: cuando.comido_en, zona })
      const avisar = () => onRegistrado(registrado, que, cuando.momento)
      if (ofrecer) {
        setOfrecida({ oferta: ofrecer, avisar })
      } else {
        setAbierta(false)
        avisar()
      }
    } catch (motivo) {
      candado.current = false
      setError(`No se pudo registrar «${que}». ${mensajeDeFallo(motivo)}`)
    } finally {
      setGuardando(null)
    }
  }

  function registrarLista(evento: FormEvent) {
    evento.preventDefault()
    setMostrarErrores(true)
    const { items, ingredientes } = lista
    if (!items || !ingredientes) {
      setError(
        lista.renglones.length === 0
          ? 'Agregá al menos un alimento.'
          : 'Revisá las cantidades: hay una que no sirve.'
      )
      return
    }
    const { valor } = leer(unNombre, nombreDeLaLista)
    if (valor === undefined) return
    const yaEsHabitual = (comidas.data ?? []).some(
      (c) => normalizar(c.nombre) === normalizar(valor)
    )
    void registrar(
      valor,
      'alimentos',
      (cuandoFue) =>
        registrarComida({ ...cuandoFue, momento: cuando.momento, nombre: valor, items }),
      items.length > 1 && !yaEsHabitual
        ? { nombre: valor, momento: cuando.momento, ingredientes }
        : null
    )
  }

  function registrarAOjo(evento: FormEvent) {
    evento.preventDefault()
    setMostrarErrores(true)
    const leida = leerEstimacion(estimacion)
    if (!leida) return
    void registrar(leida.nombre, 'a-ojo', (cuandoFue) =>
      registrarEstimacion({ ...cuandoFue, ...leida, momento: cuando.momento })
    )
  }

  const pie = (clave: string) => (
    <>
      {error ? (
        <Alert>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" className="self-end" disabled={guardando !== null}>
        {guardando === clave ? <Spinner /> : null}
        {guardando === clave ? 'Registrando…' : 'Registrar'}
      </Button>
    </>
  )

  return (
    <>
      <Hoja
        abierta={abierta}
        hayCambios={() => !ofrecida && hayAlgoCargado}
        onCerrar={() => void cerrar()}
        origen={origen}
        titulo={
          ofrecida
            ? '¿La guardás como habitual?'
            : dia === hoy
              ? 'Registrar'
              : `Registrar · ${nombreDelDia(dia, hoy)}`
        }
      >
        {ofrecida ? (
          <OfrecerHabitual
            oferta={ofrecida.oferta}
            onGuardada={() => setAbierta(false)}
            onAhoraNo={() => void cerrar()}
          />
        ) : (
          <>
            <CamposDeCuando
              {...cuando}
              onMomento={(m) => {
                setMomento(m)
                setError(null)
              }}
              onHora={(h) => {
                setHora(h)
                setError(null)
              }}
            />
            <Tabs
              value={pestana}
              onValueChange={(p) => {
                setPestana(p)
                setError(null)
                setMostrarErrores(false)
              }}
            >
              <TabsBar tabs={PESTANAS} />
              <TabsContent value="siempre" className="flex flex-col gap-4">
                <LoDeSiempre
                  momento={cuando.momento}
                  guardando={guardando}
                  onArmar={() => setPestana('alimentos')}
                  onHabitual={(comida) =>
                    void registrar(comida.nombre, comida.id, (cuandoFue) =>
                      registrarComida({
                        ...entradaDesdeComida(comida, cuando.momento),
                        ...cuandoFue,
                      })
                    )
                  }
                  onReciente={(registro) =>
                    void registrar(registro.nombre, registro.id, (cuandoFue) =>
                      repetir({ registro, momento: cuando.momento, ...cuandoFue })
                    )
                  }
                />
                {error ? (
                  // Pegado abajo: la opción que se tocó puede estar lejos del principio y del final de la lista.
                  <Alert className="sticky bottom-0 z-10">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                ) : null}
              </TabsContent>
              <TabsContent value="alimentos">
                <form noValidate className="flex flex-col gap-4" onSubmit={registrarLista}>
                  <AlimentosConNombre
                    lista={lista}
                    control={alimentoNuevo.control}
                    onCrearAlimento={alimentoNuevo.crear}
                    nombre={nombreDeLaLista}
                    errorDelNombre={
                      mostrarErrores ? leer(unNombre, nombreDeLaLista).error : undefined
                    }
                    onNombre={setNombre}
                    ocultarNumeros={ocultarNumeros}
                  />
                  {pie('alimentos')}
                </form>
              </TabsContent>
              <TabsContent value="a-ojo">
                <form noValidate className="flex flex-col gap-4" onSubmit={registrarAOjo}>
                  <CamposDeEstimacion
                    valor={estimacion}
                    onCambio={setEstimacion}
                    mostrarErrores={mostrarErrores}
                    ocultarNumeros={ocultarNumeros}
                  />
                  {pie('a-ojo')}
                </form>
              </TabsContent>
            </Tabs>
            {alimentoNuevo.dialogo}
          </>
        )}
      </Hoja>
      {dialogo}
    </>
  )
}
