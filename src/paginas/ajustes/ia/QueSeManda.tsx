/** Qué sale de la app y hacia dónde, antes de cargar nada. */
export function QueSeManda() {
  return (
    <div className="flex flex-col gap-2 text-m3-body-md text-on-surface-variant">
      <p>
        Es opcional: sin configurar nada, Antojo funciona igual. Cuando tocás «Interpretar», se
        mandan al proveedor del modelo elegido lo que escribiste y la lista común de alimentos con
        sus porciones. Nada más: ni tus alimentos, ni lo que registraste, ni tu cuenta.
      </p>
      <p>
        Antojo no guarda ese texto. Lo que haga el proveedor con él depende de sus condiciones, y el
        uso te lo cobra a vos. Las calorías y los nutrientes nunca salen de la IA.
      </p>
    </div>
  )
}
