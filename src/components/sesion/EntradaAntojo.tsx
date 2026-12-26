import type { ComponentProps } from 'react'
import { PaginaEntrada } from '@/components/pagina-entrada'
import { PieMarca } from '@/components/pie-marca'
import { SelectorTema } from '@/components/selector-tema'
import { MARCA, VERSION } from '@/lib/marca'

type Props = Omit<ComponentProps<typeof PaginaEntrada>, 'marca' | 'pie'>

/** Toda pantalla anterior al shell: la marca, el pie y el selector de tema, que ahí no tiene Ajustes donde estar. */
export function EntradaAntojo(props: Props) {
  return (
    <>
      <PaginaEntrada
        marca={MARCA}
        pie={
          <PieMarca
            nombre={MARCA.nombre}
            version={VERSION}
            marca={{ nombre: 'Guarnold', url: 'https://guarnold.com.ar' }}
            repoUrl="https://github.com/Facundo-Guarnier/antojo"
          />
        }
        {...props}
      />
      <SelectorTema flotante />
    </>
  )
}
