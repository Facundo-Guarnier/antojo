import { Cherry } from 'lucide-react'
import type { Marca } from '@/components/marca-app'

declare const __APP_VERSION__: string

/** El nombre y el logo de la app: los usan el shell y las pantallas sin sesión. */
export const MARCA: Marca = { nombre: 'Antojo', logo: <Cherry aria-hidden="true" /> }

/** La `version` de `package.json`. */
export const VERSION = __APP_VERSION__
