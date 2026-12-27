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
