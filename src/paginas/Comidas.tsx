import { Plus } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import { Button } from '@/components/ui/button'
import { Fab } from '@/components/ui/fab'
import { Tabs, TabsBar, TabsContent } from '@/components/ui/tabs'
import { ListaDelCatalogo } from '@/paginas/comidas/alimentos/ListaDelCatalogo'
import { ListaDeHabituales } from '@/paginas/comidas/habituales/ListaDeHabituales'

const PESTANAS = [
  { value: 'habituales', label: 'Habituales' },
  { value: 'alimentos', label: 'Alimentos' },
]
const CREAR = {
  habituales: { a: '/comidas/nueva', etiqueta: 'Crear comida' },
  alimentos: { a: '/comidas/alimentos/nuevo', etiqueta: 'Crear alimento' },
}

export default function Comidas() {
  const [parametros, setParametros] = useSearchParams()
  const navegar = useNavigate()
  const pestana = parametros.get('pestana') === 'alimentos' ? 'alimentos' : 'habituales'
  const crear = CREAR[pestana]

  return (
    <PaginaAntojo
      title="Comidas"
      tituloDeLaPestana="Comidas"
      actions={
        <Button asChild className="max-[600px]:hidden">
          <Link to={crear.a}>
            <Plus aria-hidden="true" />
            {crear.etiqueta}
          </Link>
        </Button>
      }
    >
      <Tabs
        value={pestana}
        // Los filtros son de cada pestaña: al cambiar no se arrastran.
        onValueChange={(v) =>
          setParametros(v === 'alimentos' ? { pestana: v } : {}, {
            replace: true,
            preventScrollReset: true,
          })
        }
      >
        <TabsBar tabs={PESTANAS} />
        <TabsContent value="habituales">
          <ListaDeHabituales />
        </TabsContent>
        <TabsContent value="alimentos">
          <ListaDelCatalogo />
        </TabsContent>
      </Tabs>
      <Fab
        data-flotante="compacto"
        className="fixed right-4 bottom-[calc(var(--barra-inferior-alto,env(safe-area-inset-bottom))+1rem)] z-20 min-[600px]:hidden teclado:hidden"
        icon={<Plus aria-hidden="true" />}
        aria-label={crear.etiqueta}
        onClick={() => void navegar(crear.a)}
      />
    </PaginaAntojo>
  )
}
