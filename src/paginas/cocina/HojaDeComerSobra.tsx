import { useState } from 'react'
import { useRegistrarComida, type Momento, type Registrado } from '@/datos/registros'
import type { Tanda } from '@/datos/tandas'
import { diaLogico, zonaDelDispositivo } from '@/lib/dia'
import {
  describirTanda,
  escribirNumero,
  leerPorcionesDe,
  unaPorcion,
} from '@/paginas/cocina/porciones'
import { SelectorDePorciones } from '@/paginas/cocina/SelectorDePorciones'
import { CamposDeCuando } from '@/paginas/hoy/CamposDeCuando'
import { resolverCuando } from '@/paginas/hoy/cuando'
import { Hoja } from '@/paginas/hoy/Hoja'
import type { AvisarRegistrado } from '@/paginas/hoy/useAccionesDeRegistro'
import { useAhora } from '@/paginas/hoy/useAhora'
import { PieDeHoja } from '@/paginas/semana/PieDeHoja'
import { useGuardadoDeHoja } from '@/paginas/semana/useGuardadoDeHoja'

interface Props {
  tanda: Tanda
  origen: HTMLElement | null
  onRegistrado: AvisarRegistrado
}

/** Registrar hoy las porciones que sean de algo ya cocinado. Nace abierta y se cierra sola. */
export function HojaDeComerSobra({ tanda, origen, onRegistrado }: Props) {
  const { nombre } = tanda
  const [zona] = useState(zonaDelDispositivo)
  const [referencia] = useState(() => new Date())
  const ahora = useAhora()
  const [abierta, setAbierta] = useState(true)
  const [texto, setTexto] = useState(() => escribirNumero(unaPorcion(tanda)))
  const [momento, setMomento] = useState<Momento | null>(null)
  const [hora, setHora] = useState<string | null>(null)
  const { guardando, error, setError, guardar, alCerrar } = useGuardadoDeHoja()
  const { mutateAsync: registrar } = useRegistrarComida()

  const dia = diaLogico(referencia, zona)
  const cuando = resolverCuando({ dia, zona, esHoy: true, referencia, ahora, momento, hora })
  const leidas = leerPorcionesDe(tanda, texto)

  function terminar() {
    alCerrar()
    setAbierta(false)
  }

  async function comer() {
    if (leidas.error !== undefined || cuando.error) {
      setError('Revisá lo que está marcado.')
      return
    }
    let registrado: Registrado | undefined
    const listo = await guardar('comer', `No se pudo registrar «${nombre}».`, async () => {
      registrado = await registrar({
        nombre,
        momento: cuando.momento,
        comido_en: cuando.comido_en,
        zona,
        tanda_id: tanda.id,
        porciones: leidas.valor,
      })
    })
    if (!listo || !registrado) return
    terminar()
    onRegistrado(registrado, nombre, cuando.momento)
  }

  return (
    <Hoja
      abierta={abierta}
      hayCambios={() => false}
      onCerrar={terminar}
      origen={origen}
      titulo={`Comí «${nombre}»`}
    >
      <SelectorDePorciones
        etiqueta="Cuántas porciones"
        apoyo={`${describirTanda(tanda)}.`}
        texto={texto}
        error={leidas.error}
        onTexto={(t) => {
          setTexto(t)
          setError(null)
        }}
      />
      <CamposDeCuando
        momento={cuando.momento}
        hora={cuando.hora}
        error={cuando.error}
        onMomento={setMomento}
        onHora={setHora}
      />
      <PieDeHoja
        error={error}
        ocupada={guardando !== null}
        accion={{ quieta: 'Registrar', ocupada: 'Registrando…' }}
        onAccion={() => void comer()}
      />
    </Hoja>
  )
}
