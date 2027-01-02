import { useState } from 'react'
import { toast } from '@/components/ui/sonner'
import { useAjustarTanda, type Tanda } from '@/datos/tandas'
import { calcularAjuste, type Motivo } from '@/paginas/cocina/ajuste'
import {
  describirTanda,
  escribirLoQueQueda,
  escribirNumero,
  unaPorcion,
} from '@/paginas/cocina/porciones'
import { SelectorDePorciones } from '@/paginas/cocina/SelectorDePorciones'
import { GrupoDeOpciones } from '@/paginas/comidas/formulario/GrupoDeOpciones'
import { avisar } from '@/paginas/hoy/avisos'
import { Hoja } from '@/paginas/hoy/Hoja'
import { mensajeDeFallo } from '@/paginas/hoy/mensajeDeFallo'
import { PieDeHoja } from '@/paginas/semana/PieDeHoja'
import { useGuardadoDeHoja } from '@/paginas/semana/useGuardadoDeHoja'

const MOTIVOS: { valor: Motivo; etiqueta: string }[] = [
  { valor: 'otra-persona', etiqueta: 'La comió otra persona' },
  { valor: 'tirada', etiqueta: 'La tiré' },
  { valor: 'salieron', etiqueta: 'Salieron más o menos porciones' },
]

interface Props {
  tanda: Tanda
  origen: HTMLElement | null
}

/** Corregir cuántas porciones quedan sin registrar nada. Nace abierta y se cierra sola. */
export function HojaDeAjustarTanda({ tanda, origen }: Props) {
  const { id, nombre, porciones, descartadas } = tanda
  const [abierta, setAbierta] = useState(true)
  const [motivo, setMotivo] = useState<Motivo>('otra-persona')
  const [texto, setTexto] = useState(() => escribirNumero(unaPorcion(tanda)))
  const { guardando, error, setError, guardar, alCerrar } = useGuardadoDeHoja()
  const { mutateAsync: ajustar } = useAjustarTanda()
  const ajuste = calcularAjuste(tanda, motivo, texto)

  function terminar() {
    alCerrar()
    setAbierta(false)
  }

  async function deshacer(ajustada: Pick<Tanda, 'porciones' | 'descartadas'>) {
    try {
      await ajustar({ id, porciones, descartadas, previa: ajustada })
      avisar(`Deshecho: «${nombre}» quedó como estaba.`)
    } catch (motivoDelFallo) {
      toast.error(`No se pudo deshacer. ${mensajeDeFallo(motivoDelFallo)}`, {
        action: { label: 'Reintentar', onClick: () => void deshacer(ajustada) },
      })
    }
  }

  async function aplicar() {
    if (ajuste.error !== undefined) {
      setError('Revisá cuántas porciones.')
      return
    }
    const { cambios, quedan } = ajuste.valor
    const previa = { porciones, descartadas }
    const listo = await guardar('ajustar', `No se pudo ajustar «${nombre}».`, () =>
      ajustar({ id, ...cambios, previa })
    )
    if (!listo) return
    avisar(
      quedan > 0
        ? `«${nombre}»: ${escribirLoQueQueda(quedan).toLowerCase()}.`
        : `«${nombre}»: no queda nada.`,
      { action: { label: 'Deshacer', onClick: () => void deshacer({ ...previa, ...cambios }) } }
    )
    terminar()
  }

  return (
    <Hoja
      abierta={abierta}
      hayCambios={() => false}
      onCerrar={terminar}
      origen={origen}
      titulo={`Ajustar «${nombre}»`}
    >
      <p className="text-m3-body-md text-on-surface-variant">{describirTanda(tanda)}.</p>
      <GrupoDeOpciones
        etiqueta="Qué pasó"
        valor={motivo}
        opciones={MOTIVOS}
        onValor={(nuevo) => {
          setMotivo(nuevo)
          setTexto(escribirNumero(nuevo === 'salieron' ? porciones : unaPorcion(tanda)))
          setError(null)
        }}
      />
      <SelectorDePorciones
        etiqueta={motivo === 'salieron' ? 'Cuántas salieron en total' : 'Cuántas porciones'}
        texto={texto}
        error={ajuste.error}
        apoyo={
          ajuste.valor && ajuste.valor.quedan > 0
            ? `Después: ${escribirLoQueQueda(ajuste.valor.quedan).toLowerCase()}.`
            : 'Después no queda ninguna y sale de la heladera.'
        }
        onTexto={(t) => {
          setTexto(t)
          setError(null)
        }}
      />
      <PieDeHoja
        error={error}
        ocupada={guardando !== null}
        accion={{ quieta: 'Guardar', ocupada: 'Guardando…' }}
        onAccion={() => void aplicar()}
      />
    </Hoja>
  )
}
