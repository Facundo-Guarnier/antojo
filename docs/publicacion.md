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

## Secreto de la carga por texto con IA

Se carga **antes** de mergear a `main` la versión que trae las edge functions. Si falta, el despliegue de la base frena sin aplicar
nada, pero el sitio nuevo sale igual y nadie podría aceptar el consentimiento nuevo.

En Supabase, `Edge Functions → Secrets`:

- **`ANTOJO_CLAVE_MAESTRA_IA`**: cifra las claves de IA de cada persona. Se genera en PowerShell 7 y va directo al portapapeles, sin mostrarse:

  ```powershell
  $b = [byte[]]::new(32); [Security.Cryptography.RandomNumberGenerator]::Fill($b); [Convert]::ToBase64String($b) | Set-Clipboard
  ```

  Se pega en el panel y en el gestor de contraseñas, y en ningún otro lado: ni en un `.env`, ni en un chat, ni en GitHub. Después,
  copiar otra cosa y, si está activado, borrarla del historial del portapapeles (`Win + V`).
  Si se pierde o se cambia, nadie pierde datos, pero cada persona tiene que cargar sus claves de nuevo.

Los sitios que pueden llamar a las functions no son un secreto: están en `supabase/functions/_shared/entorno.ts`. Si cambia el
dominio, se cambia ahí.

Las claves de los proveedores no van acá: cada persona carga la suya en Ajustes.

El esquema `antojo` lo crean y lo exponen las migraciones: no hay que tocarlo a mano.

## Antes de cargar datos reales

- Copia diaria de la base, con la restauración probada. Cuando exista, revisar el texto del consentimiento: hoy dice que lo
  borrado se elimina de verdad.
- Que los agentes pidan permiso para consultar producción en todos los repos que comparten la base.

## Cada publicación

1. PR de `dev` a `main`, con el merge autorizado por el owner. Antes, `npm run test:integracion`, `npm run test:e2e` y
   `npm run test:pwa` en la PC: el CI no los corre (los dos primeros necesitan la base local).
2. Mergear solo con «Listo para main» en verde: sale cuando la versión ya subió en la rama y los tests, CodeQL y el plan de la
   base terminaron bien.
3. Al mergear, GitHub aplica las migraciones y publica las edge functions que cambiaron, y Netlify publica el sitio. GitHub y Netlify
   son independientes: si falla la base, el sitio nuevo sale igual. Mirar que los dos terminen bien.

## Service worker

El sitio publicado instala `public/sw.js`, que guarda los archivos de la app para abrirla sin conexión.

- El build le escribe la versión de `package.json` y la lista de archivos (`version-sw.ts`), y falla si faltan las marcas.
- `/sw.js` se sirve con `Cache-Control: no-cache` (`public/_headers`). No cambiarlo: es como llega una versión nueva.
- Quien tiene la app abierta sigue con la versión anterior hasta tocar «Actualizar». La base tiene que seguir aceptando sus
  pedidos: las migraciones no rompen lo que la app anterior usa.
- Volver atrás se hace publicando de nuevo, no quitando `sw.js`: el que ya está instalado seguiría en los dispositivos.
