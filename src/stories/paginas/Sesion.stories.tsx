import type { Story } from '@ladle/react'
import { MemoryRouter } from 'react-router-dom'
import { PantallaConsentimiento } from '@/components/sesion/PantallaConsentimiento'
import {
  PantallaCargando,
  PantallaDeErrorDeSesion,
  PantallaSinConfigurar,
} from '@/components/sesion/PantallasDeEspera'
import { SinAcceso } from '@/components/sesion/SinAcceso'
import Entrar from '@/paginas/Entrar'
import { ConSesion } from '../_mocks/sesion'

/** Lo que se ve antes del shell. En producción el login es de Guarnold ID: «Entrar» es el local. */
export default { title: 'Páginas / Sesión' }

const fallar = () => Promise.reject(new Error('sin red'))

export const EntrarEnLocal: Story = () => (
  <MemoryRouter>
    <Entrar />
  </MemoryRouter>
)
export const Cargando: Story = () => <PantallaCargando />
export const SinPoderVerificar: Story = () => (
  <PantallaDeErrorDeSesion
    error={Object.assign(new Error('cuenta respondió 503'), { status: 503 })}
    mensaje="No se pudo verificar tu sesión"
    onReintentar={() => {}}
  />
)
export const SinConfigurar: Story = () => (
  <PantallaSinConfigurar faltantes={['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY']} />
)
export const CuentaSinAcceso: Story = () => (
  <ConSesion>
    <SinAcceso email="invitada@ejemplo.com" />
  </ConSesion>
)
export const Consentimiento: Story = () => (
  <ConSesion>
    <PantallaConsentimiento onAceptar={async () => {}} />
  </ConSesion>
)
/** Tocar el botón muestra el error: la pantalla no deja pasar si no se pudo guardar. */
export const ConsentimientoQueFalla: Story = () => (
  <ConSesion>
    <PantallaConsentimiento onAceptar={fallar} />
  </ConSesion>
)
