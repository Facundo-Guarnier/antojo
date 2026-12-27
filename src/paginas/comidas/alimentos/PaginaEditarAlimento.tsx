import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import { toast } from '@/components/ui/sonner'
import { esPropio, useAlimentos, type Alimento } from '@/datos/alimentos'
import { PARA_EDITAR, useAlDia } from '@/datos/paraEditar'
import { AlimentoQueNoEsta } from '@/paginas/comidas/alimentos/AlimentoQueNoEsta'
import { FormularioDeAlimento } from '@/paginas/comidas/alimentos/FormularioDeAlimento'
import { Carga } from '@/paginas/comidas/Carga'
import { useAvisoDeCambios } from '@/paginas/comidas/formulario/useAvisoDeCambios'

const LISTA = { a: '/comidas?pestana=alimentos', etiqueta: 'Volver a los alimentos' }

/** Crear un alimento o cambiar uno propio. */
export default function PaginaEditarAlimento() {
  const { id } = useParams()
  return id ? <Editar id={id} /> : <Crear />
}

function Crear() {
  const [parametros] = useSearchParams()
  return (
    <PaginaAntojo
      title="Alimento nuevo"
      tituloDeLaPestana="Alimento nuevo"
      ancho="lectura"
      volver={LISTA}
    >
      <Formulario nombre={parametros.get('nombre')?.slice(0, 120)} salirA={LISTA.a} />
    </PaginaAntojo>
  )
}

function Editar({ id }: { id: string }) {
  const consulta = useAlDia(useAlimentos(PARA_EDITAR))
  const alimento = consulta.data?.find((a) => a.id === id)
  const detalle = `/comidas/alimentos/${id}`
  return (
    <PaginaAntojo
      title="Editar alimento"
      tituloDeLaPestana="Editar alimento"
      ancho="lectura"
      volver={{ a: detalle, etiqueta: 'Volver al alimento' }}
    >
      <Carga consulta={consulta} siFalla="No pudimos traer el alimento">
        {() =>
          // Los del catálogo no se editan.
          alimento && esPropio(alimento) ? (
            <Formulario alimento={alimento} salirA={detalle} />
          ) : (
            <AlimentoQueNoEsta />
          )
        }
      </Carga>
    </PaginaAntojo>
  )
}

function Formulario(props: { alimento?: Alimento; nombre?: string; salirA: string }) {
  const { alimento, nombre, salirA } = props
  const navegar = useNavigate()
  const [sucio, setSucio] = useState(false)
  const { dialogo, dejarSalir } = useAvisoDeCambios(sucio)
  return (
    <>
      <FormularioDeAlimento
        alimento={alimento}
        nombre={nombre}
        onSucio={setSucio}
        onCancelar={() => void navegar(salirA)}
        onGuardado={(guardado) => {
          dejarSalir()
          toast(`Guardaste «${guardado.nombre}».`)
          void navegar(`/comidas/alimentos/${guardado.id}`, { replace: true })
        }}
      />
      {dialogo}
    </>
  )
}
