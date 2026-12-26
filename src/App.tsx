import { SelectorTema } from '@/components/selector-tema'

/** Pantalla provisoria: se reemplaza por las rutas y el shell en la etapa 1 (plans/PRIMERA-VERSION-2026-12.md). */
export default function App() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-2 bg-surface p-6 text-on-surface">
      <h1 className="text-m3-headline-md">Antojo</h1>
      <p className="text-m3-body-lg text-on-surface-variant">Todavía no hay nada para usar.</p>
      <SelectorTema flotante />
    </main>
  )
}
