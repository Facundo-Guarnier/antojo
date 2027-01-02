# Learnings

> Memoria entre sesiones. Leer al inicio. Al cierre se guarda lo que cumple la regla y se avisa en una línea.
> Formato: 1 línea/aprendizaje, comprimido, ⊥ prosa.
>
>     - [YYYY-MM-DD] <contexto>: <aprendizaje>

- [2026-12-26] CSP: Zod prueba `new Function` y viola `script-src` → importar de `src/lib/validacion.ts`, ⊥ de `zod`. Solo se ve en el build con `public/_headers`, ⊥ en dev.
- [2026-12-26] Stories: servir el `build/` de Ladle con un servidor estático pelado. `vite preview` de este repo le aplica la CSP y falla `pantalla-sin-descargar`.
- [2026-12-26] E2E: `npx playwright test --workers=3` pasó 63/63 en 3,2 min (cada prueba crea su cuenta); con 1, ~6 min.
- [2026-12-26] Vitest falla entero si el cwd tiene la unidad en minúscula (`d:\`) → `cd D:/` antes.
- [2026-12-26] Reemplazar algo guardado con dos pedidos (crear + borrar) duplica si se corta → una RPC todo o nada (`reemplazar_registro`).
- [2026-12-26] Sesión central: el pase renovado puede ser de OTRA cuenta → `obtenerToken` tira error; si no, el pedido en curso guarda datos de A en B.
- [2026-12-28] react-query 5: `refetch()` de una consulta sin datos vuelve a `pending` y borra el error → el aviso con «Reintentar» se desmonta y pierde el foco. Usar `useFalloConReintento`.
- [2026-12-28] El plan trae anidados comida y alimentos → toda escritura en `alimentos` o `comidas` invalida también `claves.plan`.
- [2026-12-28] `verificar:stories` mira el 61000 por defecto → acá `LADLE_URL=http://localhost:61004`.
- [2026-12-28] Una mutación de react-query guarda sus variables en la caché → un secreto nunca va por `useMutation` (`useGuardarClaveIA` es una función async).
- [2026-12-28] La base compartida solo publica las functions de guarnold-id → E2E e integración corren las de Antojo en el proceso de la prueba con `tests/apoyo/functions-de-ia.ts`, contra la base real y con el proveedor simulado.
- [2027-01-01] Vitest: `vi.resetModules` no rearma los módulos de `vi.mock` → sus clases de error quedan las de la primera carga (`instanceof` falla contra las nuevas).
- [2027-01-01] PWA: `context.setOffline` de Playwright no corta los pedidos que salen por el service worker → para probar sin conexión, apagar el server.
