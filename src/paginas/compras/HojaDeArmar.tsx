import { useState } from 'react'
import { Campo } from '@/components/campo'
import { useConfirmar } from '@/components/dialogo-confirmar'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { AccionesDeLaLista, Lista } from '@/datos/lista'
import {
  errorDelRango,
  escribirRango,
  rangoDe,
  rangoInicial,
  type Opcion,
} from '@/paginas/compras/rangos'
import { avisar } from '@/paginas/hoy/avisos'
import { Hoja } from '@/paginas/hoy/Hoja'
import { mensajeDeFallo } from '@/paginas/hoy/mensajeDeFallo'

const ETIQUETA: Record<Opcion, string> = {
  esta: 'Lo que queda de esta semana',
  proxima: 'La semana que viene',
  'a-mano': 'Elegir los días',
}

interface Props {
  lista: Lista | null
  /** Ya hay algo del plan en la lista: se puede actualizar o empezar de nuevo. */
  hayLista: boolean
  sinRed: boolean
  hoy: string
  origen: HTMLElement | null
  rearmar: AccionesDeLaLista['rearmar']
}

/** De qué días del plan sale la lista. */
export function HojaDeArmar({ lista, hayLista, sinRed, hoy, origen, rearmar }: Props) {
  const [abierta, setAbierta] = useState(true)
  const [inicial] = useState(() => rangoInicial(lista, hoy))
  const [opcion, setOpcion] = useState<Opcion>(inicial.opcion)
  const [aMano, setAMano] = useState({ desde: inicial.desde, hasta: inicial.hasta })
  const [armando, setArmando] = useState<'actualizar' | 'nueva' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dialogo, confirmar] = useConfirmar()
  const rango = opcion === 'a-mano' ? aMano : rangoDe(opcion, hoy)
  const yaPaso = Boolean(lista?.hasta && rango.desde && lista.hasta < rango.desde)

  async function armar(nueva: boolean) {
    if (armando || sinRed) return
    const malo = errorDelRango(rango, hoy)
    setError(malo)
    if (malo) return
    if (nueva) {
      const seguir = await confirmar({
        titulo: '¿Empezar una lista nueva?',
        descripcion:
          'Se va lo de la lista actual: lo tachado, lo que quitaste y las cantidades que corregiste. Lo que agregaste a mano y no compraste queda.',
        accion: 'Empezar de nuevo',
        destructivo: true,
      })
      if (!seguir) return
    }
    setArmando(nueva ? 'nueva' : 'actualizar')
    try {
      await rearmar({ ...rango, nueva })
      avisar(hayLista && !nueva ? 'La lista está al día con el plan.' : 'Armaste la lista.')
      setAbierta(false)
    } catch (fallo) {
      setError(`No pudimos armar la lista. ${mensajeDeFallo(fallo)}`)
    } finally {
      setArmando(null)
    }
  }

  // Sin `disabled`: el botón conserva el foco mientras arma y si se corta la conexión.
  const alTocar = {
    size: 'lg',
    className: 'aria-disabled:opacity-(--md-disabled-content)',
    'aria-disabled': sinRed || armando !== null,
  } as const

  const cambiarFecha = (campo: 'desde' | 'hasta') => (e: { target: { value: string } }) => {
    setAMano({ ...aMano, [campo]: e.target.value })
    setError(null)
  }

  return (
    <Hoja
      abierta={abierta}
      onCerrar={() => {
        if (!armando) setAbierta(false)
      }}
      hayCambios={() => false}
      titulo={hayLista ? 'Actualizar con el plan' : 'Armar la lista'}
      origen={origen}
    >
      <div className="grid gap-1.5">
        <p id="que-dias" className="text-m3-label-lg">
          Para qué días
        </p>
        <ToggleGroup
          type="single"
          variant="outline"
          aria-labelledby="que-dias"
          className="grid grid-cols-1 gap-2"
          value={opcion}
          onValueChange={(nueva) => {
            if (!nueva) return
            setOpcion(nueva as Opcion)
            setError(null)
          }}
        >
          {(['esta', 'proxima', 'a-mano'] as const).map((cual) => (
            <ToggleGroupItem
              key={cual}
              value={cual}
              className="h-auto min-h-14 flex-col items-start gap-0 px-4 py-2 text-left whitespace-normal"
            >
              <span>{ETIQUETA[cual]}</span>
              {cual === 'a-mano' ? null : (
                <span className="text-m3-body-sm">{escribirRango(rangoDe(cual, hoy))}</span>
              )}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      {opcion === 'a-mano' ? (
        <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
          <Campo
            etiqueta="Desde"
            type="date"
            size="lg"
            min={hoy}
            value={aMano.desde}
            onChange={cambiarFecha('desde')}
          />
          <Campo
            etiqueta="Hasta"
            type="date"
            size="lg"
            min={aMano.desde || hoy}
            value={aMano.hasta}
            onChange={cambiarFecha('hasta')}
          />
        </div>
      ) : null}
      <p className="text-m3-body-md text-on-surface-variant">
        {!hayLista
          ? 'Sale de lo que planeaste y todavía no comiste. Una receta se compra entera, una sola vez. '
          : yaPaso
            ? 'La lista era de días que ya pasaron: lo del plan vuelve a quedar por comprar. Se conserva lo que agregaste y lo que corregiste. '
            : 'Al actualizar se conserva lo que tachaste, lo que agregaste y lo que corregiste. '}
        {sinRed ? 'Para armarla hace falta conexión.' : null}
      </p>
      {error ? (
        <Alert>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="mt-auto flex flex-wrap justify-end gap-2">
        {hayLista ? (
          <Button
            {...alTocar}
            variant="text"
            aria-busy={armando === 'nueva'}
            onClick={() => void armar(true)}
          >
            {armando === 'nueva' ? <Spinner /> : null}
            Empezar una lista nueva
          </Button>
        ) : null}
        <Button {...alTocar} aria-busy={armando === 'actualizar'} onClick={() => void armar(false)}>
          {armando === 'actualizar' ? <Spinner /> : null}
          {hayLista ? 'Actualizar con el plan' : 'Armar la lista'}
        </Button>
      </div>
      {dialogo}
    </Hoja>
  )
}
