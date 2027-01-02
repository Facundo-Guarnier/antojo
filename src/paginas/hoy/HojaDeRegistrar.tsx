import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  useListaDeAlimentos,
  type ListaEnEdicion,
} from '@/components/alimentos/useListaDeAlimentos'
import { useConfirmar } from '@/components/dialogo-confirmar'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import { Tabs, TabsBar, TabsContent } from '@/components/ui/tabs'
import { normalizar } from '@/datos/alimentos'
import { useComidas } from '@/datos/comidas'
import type { Planeada } from '@/datos/plan'
import {
  entradaDesdeComida,
  useRegistrarComida,
  useRegistrarEstimacion,
  entradaDesdeRegistro,
  type Momento,
  type Registrado,
  type Registro,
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
import { CargaPorTexto } from '@/paginas/hoy/escribir/CargaPorTexto'
import { useCargaEscrita } from '@/paginas/hoy/escribir/useCargaEscrita'
import { Hoja } from '@/paginas/hoy/Hoja'
import { LoDeSiempre } from '@/paginas/hoy/LoDeSiempre'
import { mensajeDeFallo } from '@/paginas/hoy/mensajeDeFallo'
import { OfrecerHabitual, type Oferta } from '@/paginas/hoy/OfrecerHabitual'
import { TotalYNombre } from '@/paginas/hoy/TotalYNombre'
import { useAhora } from '@/paginas/hoy/useAhora'
import { useCrearAlimento } from '@/paginas/hoy/useCrearAlimento'

const PESTANAS = [
  { value: 'siempre', label: 'Lo de siempre' },
  { value: 'alimentos', label: 'Alimentos' },
  { value: 'a-ojo', label: 'A ojo' },
  // Al final: en 320 px no entran las cuatro, y esta queda asomada.
  { value: 'escribir', label: 'Escribir' },
]

interface Props {
  /** El día que se está mirando. */
  dia: string
  hoy: string
  origen: HTMLElement | null
  ocultarNumeros: boolean
  /** La planeada en cuyo lugar se comió esto: todo lo que se registre la resuelve. */
  enLugarDe?: Planeada
  onRegistrado: (registrado: Registrado, nombre: string, momento: Momento) => void
}

/**
 * Registrar lo comido. Nace abierta y se cierra sola: para abrirla otra vez se monta con otra `key`, así cada vez arranca
 * vacía, salvo el texto de «Escribir» si se fue a Ajustes sin registrarlo. El día y la hora que se proponen quedan fijos
 * desde que se abre, aunque mientras tanto den las 04:00.
 */
export function HojaDeRegistrar({
  dia: diaAlAbrir,
  hoy,
  origen,
  ocultarNumeros,
  enLugarDe,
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
  const [momento, setMomento] = useState<Momento | null>(enLugarDe?.momento ?? null)
  const [hora, setHora] = useState<string | null>(null)
  const lista = useListaDeAlimentos()
  const alimentoNuevo = useCrearAlimento(lista)
  const [nombre, setNombre] = useState<string | null>(null)
  const escrita = useCargaEscrita()
  const [pestana, setPestana] = useState(escrita.texto.trim() ? 'escribir' : 'siempre')
  const [nombreDeLoEscrito, setNombreDeLoEscrito] = useState<string | null>(null)
  const navegar = useNavigate()
  const [salirA, setSalirA] = useState<string | null>(null)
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

  const cuando = resolverCuando({ dia, zona, esHoy, referencia, ahora, momento, hora })
  const propuesto = nombrePropuesto(lista.renglones.map((r) => r.alimento.nombre))
  const nombreDeLaLista = nombre ?? propuesto
  const elDeLoEscrito =
    nombreDeLoEscrito ?? nombrePropuesto(escrita.renglones.map((r) => r.alimento.nombre))
  const hayMasQueTexto =
    escrita.entendidos.length > 0 ||
    alimentoNuevo.abierto ||
    lista.renglones.length > 0 ||
    estimacion.nombre.trim() !== '' ||
    estimacion.kcal !== ''
  const hayAlgoCargado = escrita.texto.trim() !== '' || hayMasQueTexto

  // Con la hoja abierta, salir de la pantalla la cierra en vez de salir.
  useEffect(() => {
    if (!abierta && salirA) void navegar(salirA)
  }, [abierta, salirA, navegar])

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
    escrita.cancelar()
    escrita.escribir('')
    setAbierta(false)
  }

  /** El texto se conserva: se vuelve a arreglar la clave, no a escribir todo de nuevo. */
  async function irAAjustes() {
    if (hayMasQueTexto) {
      const salir = await confirmar({
        titulo: '¿Ir a Ajustes sin registrar?',
        descripcion: 'Se pierde lo que cargaste en esta hoja, menos el texto que escribiste.',
        accion: 'Ir a Ajustes',
        cancelar: 'Seguir cargando',
      })
      if (!salir) return
    }
    escrita.cancelar()
    setAbierta(false)
    setSalirA('/ajustes/ia')
  }

  async function registrar(
    que: string,
    clave: string,
    escribir: (cuando: {
      comido_en?: string
      zona: string
      plan_id?: string
    }) => Promise<Registrado>,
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
      const registrado = await escribir({
        comido_en: cuando.comido_en,
        zona,
        plan_id: enLugarDe?.id,
      })
      escrita.escribir('')
      const avisar = () => onRegistrado(registrado, que, cuando.momento)
      // Si la planeada ya tenía un registro, no se cargó nada nuevo.
      if (ofrecer && !(enLugarDe && registrado.repetido)) {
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

  /** De nuevo lo mismo, con los valores de hoy de cada alimento. */
  function registrarOtraVez(
    registro: Registro,
    cuandoFue: { comido_en?: string; zona: string; plan_id?: string }
  ) {
    const entrada = { ...entradaDesdeRegistro(registro), ...cuandoFue, momento: cuando.momento }
    return entrada.tipo === 'estimacion' ? registrarEstimacion(entrada) : registrarComida(entrada)
  }

  function registrarAlimentos(
    {
      renglones,
      items,
      ingredientes,
    }: Pick<ListaEnEdicion, 'renglones' | 'items' | 'ingredientes'>,
    elNombre: string,
    clave: string
  ) {
    setMostrarErrores(true)
    if (!items || !ingredientes) {
      setError(
        renglones.length === 0
          ? 'Agregá al menos un alimento.'
          : 'Revisá las cantidades: hay una que no sirve.'
      )
      return
    }
    const { valor } = leer(unNombre, elNombre)
    if (valor === undefined) return
    const yaEsHabitual = (comidas.data ?? []).some(
      (c) => normalizar(c.nombre) === normalizar(valor)
    )
    void registrar(
      valor,
      clave,
      (cuandoFue) =>
        registrarComida({ ...cuandoFue, momento: cuando.momento, nombre: valor, items }),
      items.length > 1 && !yaEsHabitual
        ? { nombre: valor, momento: cuando.momento, ingredientes }
        : null
    )
  }

  function registrarLoEscrito() {
    const [pendiente] = escrita.pendientes
    if (pendiente) {
      setError(
        pendiente.fragmento
          ? `Falta resolver «${pendiente.fragmento}»: buscalo o quitalo.`
          : 'Falta resolver un alimento: buscalo o quitalo.'
      )
      return
    }
    registrarAlimentos(escrita, elDeLoEscrito, 'escribir')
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

  const pie = (clave: string, size?: 'lg') => (
    <>
      {error ? (
        <Alert>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" size={size} className="self-end" disabled={guardando !== null}>
        {guardando === clave ? <Spinner /> : null}
        {guardando === clave ? 'Registrando…' : 'Registrar'}
      </Button>
    </>
  )

  const accion = enLugarDe ? 'Comí otra cosa' : 'Registrar'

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
              ? accion
              : `${accion} · ${nombreDelDia(dia, hoy)}`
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
            {enLugarDe ? (
              <p className="text-m3-body-md wrap-break-word text-on-surface-variant">
                En lugar de «{enLugarDe.nombre}».
              </p>
            ) : null}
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
              <TabsBar tabs={PESTANAS} mode="scrollable" />
              <TabsContent value="siempre" className="flex flex-col gap-4">
                <LoDeSiempre
                  momento={cuando.momento}
                  hoy={hoy}
                  guardando={guardando}
                  onArmar={() => setPestana('alimentos')}
                  onSobra={(tanda, porciones) =>
                    void registrar(tanda.nombre, tanda.id, (cuandoFue) =>
                      registrarComida({
                        ...cuandoFue,
                        momento: cuando.momento,
                        nombre: tanda.nombre,
                        tanda_id: tanda.id,
                        porciones,
                      })
                    )
                  }
                  onComida={(comida) =>
                    void registrar(comida.nombre, comida.id, (cuandoFue) =>
                      registrarComida({
                        ...entradaDesdeComida(comida, cuando.momento),
                        ...cuandoFue,
                      })
                    )
                  }
                  onReciente={(registro) =>
                    void registrar(registro.nombre, registro.id, (cuandoFue) =>
                      registrarOtraVez(registro, cuandoFue)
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
                <form
                  noValidate
                  className="flex flex-col gap-4"
                  onSubmit={(evento) => {
                    evento.preventDefault()
                    registrarAlimentos(lista, nombreDeLaLista, 'alimentos')
                  }}
                >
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
              <TabsContent value="escribir">
                <CargaPorTexto
                  carga={escrita}
                  ocultarNumeros={ocultarNumeros}
                  onIrAAjustes={() => void irAAjustes()}
                  onRegistrar={registrarLoEscrito}
                >
                  <TotalYNombre
                    totales={escrita.renglones.length > 0 ? escrita.totales : null}
                    nombre={elDeLoEscrito}
                    errorDelNombre={
                      mostrarErrores ? leer(unNombre, elDeLoEscrito).error : undefined
                    }
                    onNombre={setNombreDeLoEscrito}
                    ocultarNumeros={ocultarNumeros}
                  />
                  {pie('escribir', 'lg')}
                </CargaPorTexto>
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
