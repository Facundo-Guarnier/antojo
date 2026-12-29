import { QueryClient, QueryClientProvider, type QueryKey } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router-dom'
import { conLimites } from '@/components/shell/limites'
import { ShellAntojo } from '@/components/shell/ShellAntojo'
import { ConSesion } from './sesion'

interface Props {
  pantallas: RouteObject[]
  ruta: string
  /** Las consultas con datos. */
  datos?: [QueryKey, unknown][]
  /** Las que todavía no volvieron. Las que no están en ningún lado también se ven cargando. */
  cargando?: QueryKey[]
  conError?: QueryKey[]
}

/** Lo que sale de Ladle no contesta nunca: ni una story ni una escritura llegan a una base. */
function cortarLaRed(): () => void {
  const original = globalThis.fetch
  globalThis.fetch = (entrada, init) => {
    const url =
      typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
    return new URL(url, location.href).origin === location.origin
      ? original(entrada, init)
      : new Promise<Response>(() => {})
  }
  return () => {
    globalThis.fetch = original
  }
}

/**
 * Una pantalla real adentro del shell, con la caché ya cargada. Es como `cuatroEstadosDeConsulta`, pero con el router de
 * datos que usa la app: las pantallas con formulario lo necesitan para avisar antes de salir.
 */
export function PantallaEnElShell({
  pantallas,
  ruta,
  datos = [],
  cargando = [],
  conError = [],
}: Props) {
  const [quitarLaDelRender] = useState(cortarLaRed)
  useEffect(() => {
    quitarLaDelRender()
    return cortarLaRed()
  }, [quitarLaDelRender])

  const [cliente] = useState(() => {
    const nuevo = new QueryClient({
      defaultOptions: {
        queries: { enabled: false, retry: false, retryOnMount: false, staleTime: Infinity },
      },
    })
    // Sin desarmar el par acá adentro: `sonarjs/no-hook-setter-in-body` se cae con eso (eslint-plugin-sonarjs 4.2.3).
    for (const par of datos) nuevo.setQueryData(par[0], par[1])
    for (const queryKey of cargando) {
      nuevo
        .getQueryCache()
        .build(nuevo, { queryKey })
        .setState({ status: 'pending', fetchStatus: 'fetching', data: undefined })
    }
    for (const queryKey of conError) {
      nuevo
        .getQueryCache()
        .build(nuevo, { queryKey })
        .setState({
          status: 'error',
          fetchStatus: 'idle',
          data: undefined,
          error: Object.assign(new Error('503'), { status: 503 }),
        })
    }
    return nuevo
  })
  const [router] = useState(() =>
    createMemoryRouter([{ element: <ShellAntojo />, children: conLimites(pantallas) }], {
      initialEntries: [ruta],
    })
  )
  return (
    <QueryClientProvider client={cliente}>
      <ConSesion>
        <RouterProvider router={router} />
      </ConSesion>
    </QueryClientProvider>
  )
}
