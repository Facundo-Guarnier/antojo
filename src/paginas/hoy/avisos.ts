import { toast } from '@/components/ui/sonner'

const abiertos = new Set<string | number>()

/** Un aviso de que algo salió bien. Los de error van con `toast.error`: esos no se cierran solos al abrir una hoja. */
export function avisar(...[mensaje, opciones]: Parameters<typeof toast.success>) {
  abiertos.add(toast.success(mensaje, opciones))
}

/** Al abrir una hoja: taparían los campos. Lo que ofrecen se puede hacer también desde la lista. */
export function cerrarAvisos() {
  abiertos.forEach((id) => toast.dismiss(id))
  abiertos.clear()
}
