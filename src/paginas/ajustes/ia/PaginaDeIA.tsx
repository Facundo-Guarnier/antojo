import { EsqueletoLista } from '@/components/esqueleto-lista'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import { useConfiguracionIA } from '@/paginas/ajustes/ia/configuracionDeIA'
import { QueSeManda } from '@/paginas/ajustes/ia/QueSeManda'
import { SeccionClaves } from '@/paginas/ajustes/ia/SeccionClaves'
import { SeccionModelos } from '@/paginas/ajustes/ia/SeccionModelos'
import { Consulta } from '@/paginas/hoy/Consulta'

const VOLVER = { a: '/ajustes', etiqueta: 'Volver a Ajustes' }

export default function PaginaDeIA() {
  return (
    <PaginaAntojo
      title="IA para cargar comidas"
      tituloDeLaPestana="IA para cargar comidas"
      ancho="lectura"
      volver={VOLVER}
    >
      <div className="flex flex-col gap-4">
        <QueSeManda />
        <Consulta
          consulta={useConfiguracionIA()}
          siFalla="No pudimos traer tus claves y modelos"
          cargando={<EsqueletoLista filas={4} />}
        >
          {([claves, modelos]) => (
            <>
              <SeccionClaves claves={claves} />
              <SeccionModelos claves={claves} modelos={modelos} />
            </>
          )}
        </Consulta>
      </div>
    </PaginaAntojo>
  )
}
