# Publicar Antojo

Qué falta configurar, una sola vez, para que Antojo funcione en `https://antojo.guarnold.com.ar`, y cómo se publica después.
Los pasos 1 a 4 se hacen a mano en paneles web.

## Primera vez

1. **Secretos de despliegue.** En GitHub, `Settings → Environments → produccion`: `SUPABASE_ACCESS_TOKEN` y `SUPABASE_PROD_REF`,
   los mismos que usa `guarnold-id`. Van en el entorno, no como secretos del repo. Sin ellos «Desplegar Supabase» falla y no toca
   la base. Al cargarlos, correrlo de nuevo sobre `main`: `gh workflow run desplegar-supabase.yml --ref main`.
2. **Sitio en Netlify**, conectado a la rama `main`. Comando `npm run build`, carpeta `dist`. Variables `VITE_SUPABASE_URL` y
   `VITE_SUPABASE_PUBLISHABLE_KEY` (la clave pública). `VITE_CUENTA_URL` no se define: es solo para probar en local.
   Aviso por mail solo cuando falla.
3. **Dominio** `antojo.guarnold.com.ar` en ese sitio. En otro dominio el login con Guarnold ID no funciona.
4. **Guarnold ID**, en Administración: agregar `https://antojo.guarnold.com.ar` a los orígenes (Ajustes) y dar acceso a `antojo` a
   cada persona. El alta de la app ya está en producción.
5. **Comprobar**: entrar con una cuenta con acceso y con otra sin acceso (tiene que ver «Sin acceso»), registrar una comida,
   exportar, y ver que la consola no muestre errores de CSP.

El esquema `antojo` lo crean y lo exponen las migraciones: no hay que tocarlo a mano.

## Antes de cargar datos reales

- Copia diaria de la base, con la restauración probada. Cuando exista, revisar el texto del consentimiento: hoy dice que lo
  borrado se elimina de verdad.
- Que los agentes pidan permiso para consultar producción en todos los repos que comparten la base.

## Cada publicación

1. PR de `dev` a `main`, con el merge autorizado por el owner. Antes, `npm run test:integracion` y `npm run test:e2e` en la PC: el CI
   no los corre, porque necesitan la base local.
2. Mergear solo con «Listo para main» en verde: sale cuando la versión ya subió en la rama y los tests, CodeQL y el plan de la
   base terminaron bien.
3. Al mergear, GitHub aplica las migraciones y Netlify publica el sitio. Son independientes: si falla la base, el sitio nuevo sale
   igual. Mirar que los dos terminen bien.
