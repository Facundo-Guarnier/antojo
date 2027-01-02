import { useEffect, useRef, useState, type FormEvent } from 'react'
import { itemsDe, renglonesDeItems, type Renglon } from '@/components/alimentos/renglones'
import { escribirCantidad } from '@/components/alimentos/cantidades'
import { useListaDeAlimentos } from '@/components/alimentos/useListaDeAlimentos'
import { useConfirmar } from '@/components/dialogo-confirmar'
import { EsqueletoLista } from '@/components/esqueleto-lista'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import { useAlimentos } from '@/datos/alimentos'
import {
  useCambiarRegistro,
  useReemplazarRegistro,
  type CambiosDeRegistro,
  type EntradaDeRegistro,
  type Registro,
} from '@/datos/registros'
import { useTandas } from '@/datos/tandas'
import { horaEnZona } from '@/lib/dia'
import { parsearInstante } from '@/lib/fechas'
import { escribirNumero, escribirPorciones, leerPorcionesDe } from '@/paginas/cocina/porciones'
import { SelectorDePorciones } from '@/paginas/cocina/SelectorDePorciones'
import { AlimentosConNombre } from '@/paginas/hoy/AlimentosConNombre'
import { avisar } from '@/paginas/hoy/avisos'
import { CamposDeCuando } from '@/paginas/hoy/CamposDeCuando'
import { CamposDeEstimacion } from '@/paginas/hoy/CamposDeEstimacion'
import { leerEstimacion, type Estimacion } from '@/paginas/hoy/estimacion'
import { Consulta } from '@/paginas/hoy/Consulta'
import { leerHora } from '@/paginas/hoy/cuando'
import { leer, unNombre } from '@/paginas/hoy/formularios'
import { Hoja } from '@/paginas/hoy/Hoja'
import { mensajeDeFallo } from '@/paginas/hoy/mensajeDeFallo'
import { TotalYNombre } from '@/paginas/hoy/TotalYNombre'
import { useAhora } from '@/paginas/hoy/useAhora'
import { useCrearAlimento } from '@/paginas/hoy/useCrearAlimento'

interface Props {
  registro: Registro
  origen: HTMLElement | null
  ocultarNumeros: boolean
}

/** Corregir un registro. Nace abierta, como `HojaDeRegistrar`. */
export function HojaDeEditar({ registro, origen, ocultarNumeros }: Props) {
  const [abierta, setAbierta] = useState(true)
  const alimentos = useAlimentos()
  const sucio = useRef(false)
  const [dialogo, confirmar] = useConfirmar()

  async function cerrar() {
    if (sucio.current) {
      const descartar = await confirmar({
        titulo: '¿Salir sin guardar los cambios?',
        descripcion: `«${registro.nombre}» queda como estaba.`,
        accion: 'Salir sin guardar',
        cancelar: 'Seguir editando',
      })
      if (!descartar) return
    }
    setAbierta(false)
  }

  const comun = {
    registro,
    ocultarNumeros,
    onSucio: (hay: boolean) => {
      sucio.current = hay
    },
    onListo: () => setAbierta(false),
  }

  return (
    <>
      <Hoja
        abierta={abierta}
        onCerrar={() => void cerrar()}
        hayCambios={() => sucio.current}
        titulo="Editar"
        origen={origen}
      >
        {registro.tipo === 'estimacion' ? (
          <Formulario {...comun} iniciales={[]} faltan={[]} />
        ) : (
          <Consulta
            consulta={alimentos}
            siFalla="No pudimos traer los alimentos"
            cargando={<EsqueletoLista filas={3} />}
          >
            {(catalogo) => {
              const { renglones, sinAlimento } = renglonesDeItems(registro.items, catalogo)
              return (
                <Formulario
                  {...comun}
                  iniciales={renglones}
                  faltan={sinAlimento.map((i) => i.nombre)}
                />
              )
            }}
          </Consulta>
        )}
      </Hoja>
      {dialogo}
    </>
  )
}

interface PropsDelFormulario {
  registro: Registro
  iniciales: Renglon[]
  /** Los que ya no están en el catálogo: no se pueden volver a guardar. */
  faltan: string[]
  ocultarNumeros: boolean
  onSucio: (hay: boolean) => void
  onListo: () => void
}

function Formulario({
  registro,
  iniciales,
  faltan,
  ocultarNumeros,
  onSucio,
  onListo,
}: PropsDelFormulario) {
  const ahora = useAhora()
  const instante = parsearInstante(registro.comido_en)
  const horaOriginal = instante ? horaEnZona(instante, registro.zona) : ''
  const kcalOriginal = registro.items[0]?.kcal ?? null

  const [momento, setMomento] = useState(registro.momento)
  const [hora, setHora] = useState(horaOriginal)
  const [nombre, setNombre] = useState(registro.nombre)
  const [estimacion, setEstimacion] = useState<Estimacion>({
    nombre: registro.nombre,
    tamano: registro.tamano,
    kcal: kcalOriginal === null ? '' : escribirCantidad(kcalOriginal),
  })
  const lista = useListaDeAlimentos(iniciales)
  const alimentoNuevo = useCrearAlimento(lista)
  const [itemsOriginales] = useState(() => JSON.stringify(itemsDe(iniciales)))
  const [estimacionOriginal] = useState(() => JSON.stringify(estimacion))
  const [mostrarErrores, setMostrarErrores] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const candado = useRef(false)
  const [guardando, setGuardando] = useState(false)
  const { mutateAsync: cambiar } = useCambiarRegistro()
  const { mutateAsync: reemplazar } = useReemplazarRegistro()

  const aOjo = registro.tipo === 'estimacion'
  const { tanda_id, tanda_porciones } = registro
  const deTanda = tanda_id === null || tanda_porciones === null ? null : tanda_porciones
  const porcionesOriginales = deTanda === null ? '' : escribirNumero(deTanda)
  const [porciones, setPorciones] = useState(porcionesOriginales)
  const cambiaronLasPorciones = porciones !== porcionesOriginales
  const tandas = useTandas().data
  // Sin saber cuántas quedan, decide la base. Las de este registro se pueden volver a usar.
  const hayEnTotal = tandas
    ? (tandas.find((t) => t.id === tanda_id)?.quedan ?? 0) + (deTanda ?? 0)
    : 500
  const porcionesLeidas = leerPorcionesDe({ quedan: hayEnTotal }, porciones)
  const { comido_en, error: errorDeHora } =
    hora === horaOriginal
      ? { comido_en: undefined, error: undefined }
      : leerHora(registro.dia, hora, registro.zona, ahora)
  const cambioLaLista =
    !aOjo &&
    (lista.renglones.length > 0 || iniciales.length > 0) &&
    JSON.stringify(lista.items) !== itemsOriginales

  const hayCambios =
    momento !== registro.momento ||
    hora !== horaOriginal ||
    nombre !== registro.nombre ||
    JSON.stringify(estimacion) !== estimacionOriginal ||
    cambiaronLasPorciones ||
    cambioLaLista
  useEffect(() => onSucio(hayCambios || alimentoNuevo.abierto))

  /**
   * Lo que hay que escribir, o por qué no se puede. Los números de lo ya guardado solo se rehacen si cambió lo comido. El
   * nombre de una estimación es lo comido.
   */
  function armar(): { cambios: CambiosDeRegistro; entrada: EntradaDeRegistro | null } | string {
    const leida = aOjo ? leerEstimacion(estimacion) : null
    const nuevoNombre = aOjo ? leida?.nombre : leer(unNombre, nombre).valor
    if (nuevoNombre === undefined || errorDeHora) return 'Revisá lo que está marcado.'
    if (cambioLaLista && !lista.items) {
      return lista.renglones.length === 0
        ? 'Dejá al menos un alimento. Si no lo comiste, borrá el registro.'
        : 'Revisá las cantidades: hay una que no sirve.'
    }
    if (cambiaronLasPorciones && porcionesLeidas.error !== undefined) {
      return 'Revisá cuántas porciones.'
    }
    const cambios: CambiosDeRegistro = { id: registro.id }
    if (nuevoNombre !== registro.nombre) cambios.nombre = nuevoNombre
    if (momento !== registro.momento) cambios.momento = momento
    if (comido_en) cambios.comido_en = comido_en
    if (leida && leida.tamano !== registro.tamano) cambios.tamano = leida.tamano

    const comun = { momento, nombre: nuevoNombre, comido_en }
    if (leida && (leida.kcal !== kcalOriginal || leida.nombre !== registro.nombre)) {
      const { tamano, kcal } = leida
      return { cambios, entrada: { ...comun, tipo: 'estimacion', tamano, kcal } }
    }
    if (cambiaronLasPorciones && tanda_id !== null && porcionesLeidas.valor !== undefined) {
      const { valor } = porcionesLeidas
      return { cambios, entrada: { ...comun, tipo: 'detallado', tanda_id, porciones: valor } }
    }
    if (cambioLaLista && lista.items) {
      const { comida_id } = registro
      return { cambios, entrada: { ...comun, tipo: 'detallado', comida_id, items: lista.items } }
    }
    return { cambios, entrada: null }
  }

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    if (candado.current) return
    setMostrarErrores(true)
    const armado = armar()
    if (typeof armado === 'string') {
      setError(armado)
      return
    }
    const { cambios, entrada } = armado
    if (!entrada && Object.keys(cambios).length === 1) {
      onListo()
      return
    }
    candado.current = true
    setError(null)
    setGuardando(true)
    try {
      if (entrada) await reemplazar({ registro, entrada })
      else await cambiar(cambios)
      avisar('Cambios guardados.')
      onListo()
    } catch (motivo) {
      candado.current = false
      setError(
        `No se pudieron guardar los cambios. Lo que cargaste sigue acá. ${mensajeDeFallo(motivo)}`
      )
    } finally {
      setGuardando(false)
    }
  }

  return (
    <>
      <form noValidate className="flex flex-1 flex-col gap-4" onSubmit={(e) => void guardar(e)}>
        <CamposDeCuando
          momento={momento}
          hora={hora}
          error={errorDeHora}
          onMomento={setMomento}
          onHora={setHora}
        />
        {faltan.length > 0 ? (
          <Alert>
            <AlertDescription>
              {faltan.length === 1
                ? 'Ya no está en tus alimentos: '
                : 'Ya no están en tus alimentos: '}
              {faltan.join(', ')}. Si cambiás algún alimento o una cantidad, se saca de este
              registro. Si solo cambiás el nombre, el momento o la hora, queda como está.
            </AlertDescription>
          </Alert>
        ) : null}
        {/* O las porciones o los alimentos: lo que lleva cada porción lo pone la tanda. */}
        {deTanda === null ? null : cambioLaLista ? (
          <p className="text-m3-body-md text-on-surface-variant">
            Cambiaste los alimentos. De la heladera sigue descontado lo mismo:{' '}
            {escribirPorciones(deTanda)}.
          </p>
        ) : (
          <SelectorDePorciones
            etiqueta="Cuántas porciones"
            texto={porciones}
            error={cambiaronLasPorciones ? porcionesLeidas.error : undefined}
            onTexto={(t) => {
              setPorciones(t)
              setError(null)
            }}
          />
        )}
        {cambiaronLasPorciones ? (
          <>
            <p className="text-m3-body-md text-on-surface-variant">
              Al guardar se recalculan los alimentos, con lo que llevó lo que cocinaste.
            </p>
            <TotalYNombre
              totales={null}
              nombre={nombre}
              errorDelNombre={mostrarErrores ? leer(unNombre, nombre).error : undefined}
              onNombre={setNombre}
              ocultarNumeros={ocultarNumeros}
            />
          </>
        ) : aOjo ? (
          <CamposDeEstimacion
            valor={estimacion}
            onCambio={setEstimacion}
            mostrarErrores={mostrarErrores}
            ocultarNumeros={ocultarNumeros}
          />
        ) : (
          <AlimentosConNombre
            lista={lista}
            control={alimentoNuevo.control}
            onCrearAlimento={alimentoNuevo.crear}
            nombre={nombre}
            errorDelNombre={mostrarErrores ? leer(unNombre, nombre).error : undefined}
            onNombre={setNombre}
            ocultarNumeros={ocultarNumeros}
          />
        )}
        {error ? (
          <Alert>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <div className="mt-auto flex flex-wrap justify-end gap-2">
          <Button type="submit" disabled={guardando}>
            {guardando ? <Spinner /> : null}
            {guardando ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      </form>
      {alimentoNuevo.dialogo}
    </>
  )
}
