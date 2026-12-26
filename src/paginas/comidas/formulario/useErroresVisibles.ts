import { useEffect, useRef, useState } from 'react'

/**
 * Cuándo se muestra cada error: al salir del campo o al querer guardar, no mientras se escribe por primera vez. Al
 * querer guardar, además, el foco va al primer campo que está mal.
 */
export function useErroresVisibles(errores: Record<string, string>) {
  const formulario = useRef<HTMLFormElement>(null)
  const [tocados, setTocados] = useState<readonly string[]>([])
  const [intentos, setIntentos] = useState(0)

  useEffect(() => {
    if (intentos === 0) return
    formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [intentos])

  return {
    formulario,
    errorDe: (campo: string): string | undefined =>
      intentos > 0 || tocados.includes(campo) ? errores[campo] : undefined,
    tocar: (campo: string) => setTocados((t) => (t.includes(campo) ? t : [...t, campo])),
    /** Muestra todos los errores. */
    mostrarTodos: () => setIntentos((n) => n + 1),
  }
}
