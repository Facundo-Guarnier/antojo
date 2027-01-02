import { CookingPot, Pencil } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import { Button } from '@/components/ui/button'
import { Fab } from '@/components/ui/fab'
import type { Comida } from '@/datos/comidas'
import { HojaDeCocinar } from '@/paginas/cocina/HojaDeCocinar'
import { escribirPorciones } from '@/paginas/cocina/porciones'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'
import { VistaDeReceta } from '@/paginas/comidas/recetas/VistaDeReceta'
import { cerrarAvisos } from '@/paginas/hoy/avisos'

/** Una receta, con «Cociné esto» a mano. */
export function PantallaDeReceta({ receta }: { receta: Comida }) {
  const { id, nombre, momento, rinde } = receta
  // Cada apertura lleva otra `key`: la hoja se cierra sola y la siguiente arranca de cero.
  const [hoja, setHoja] = useState<{ vez: number; origen: HTMLElement } | null>(null)
  const cocinar = (origen: HTMLElement) => {
    cerrarAvisos()
    setHoja((h) => ({ vez: (h?.vez ?? 0) + 1, origen }))
  }
  return (
    <PaginaAntojo
      title={nombre}
      tituloDeLaPestana="Receta"
      subtitle={[
        `Rinde ${escribirPorciones(rinde ?? 1)}`,
        momento ? ETIQUETA_DEL_MOMENTO[momento] : null,
      ]
        .filter(Boolean)
        .join(' · ')}
      ancho="lectura"
      volver={{ a: '/comidas?pestana=recetas', etiqueta: 'Volver a las recetas' }}
      actions={
        <>
          <Button asChild variant="tonal" size="lg" className="px-5">
            <Link to={`/comidas/${id}?editar=1`}>
              <Pencil aria-hidden="true" />
              Editar
            </Link>
          </Button>
          <Button
            size="lg"
            className="px-5 max-[600px]:hidden"
            onClick={(e) => cocinar(e.currentTarget)}
          >
            <CookingPot aria-hidden="true" />
            Cociné esto
          </Button>
        </>
      }
    >
      <VistaDeReceta receta={receta} />
      <Fab
        data-flotante="compacto"
        className="fixed right-4 bottom-[calc(var(--barra-inferior-alto,env(safe-area-inset-bottom))+1rem)] z-20 min-[600px]:hidden teclado:hidden"
        icon={<CookingPot aria-hidden="true" />}
        label="Cociné esto"
        onClick={(e) => cocinar(e.currentTarget)}
      />
      {hoja ? <HojaDeCocinar key={hoja.vez} receta={receta} origen={hoja.origen} /> : null}
    </PaginaAntojo>
  )
}
