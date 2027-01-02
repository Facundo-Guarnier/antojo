# Plan — Primera versión de Antojo

**Fecha:** 2026-12-26
**Alcance:** De la base de la app hasta la relación entre comida y sensaciones, en cuatro etapas. Queda afuera lo listado en §4.
**Estado:** Vigente
**Origen:** Pedido del owner y seis rondas de preguntas de opción múltiple (2026-12-26), más una investigación de fuentes, licencias y evidencia.

## 1. Resumen

Antojo ayuda a planificar qué comer, registrar lo comido con un toque y ver cómo cae: energía, digestión, deseo y calidad del
encuentro. Suma sugerencias para comidas con propósito, como la previa a una cita. El modelo está en
[docs/dominio.md](../docs/dominio.md) y lo que se puede sugerir, en [docs/evidencia.md](../docs/evidencia.md).

## 2. Decisiones cerradas

| # | Decisión | Detalle |
|---|---|---|
| D1 | La usan el owner y gente cercana, por invitación | Al principio no se comparte nada entre personas |
| D2 | Login con Guarnold ID | El segundo paso se exige a quien lo tiene activado, como en GuarNote |
| D3 | Sin cifrado de campos | Permisos por usuario y borrado físico. Se avisa a los invitados |
| D4 | Los agentes piden permiso para consultar producción | Se quita la aprobación automática en los repos que comparten la base y en la plantilla |
| D5 | Las sensaciones son propias de Antojo | No se lee el ánimo de GuarNote |
| D6 | Tres grupos de sensaciones, de 1 a 5 y opcionales | Energía y cansancio; digestión y cuerpo; deseo y respuesta sexual |
| D7 | Se pregunta al cerrar el día y después de un evento | Además, notas sueltas en cualquier momento |
| D8 | Comida con propósito: criterios propios, resultado y sugerencias | Solo sugerencias respaldadas en `docs/evidencia.md` |
| D9 | Sin perfil de salud | No se piden alergias, embarazo ni medicación |
| D10 | Lo comido se confirma con un toque | «Comí esto», «comí otra cosa» o «lo salteé» |
| D11 | Porciones caseras, con gramos opcionales | |
| D12 | Estimación rápida desde el principio; recetas y tandas después | Sirve tanto para comida casera como de afuera |
| D13 | Calorías y macros visibles y ocultables | Sin rojo ni reproches |
| D14 | Material You con selector de tema | Semilla inicial terracota `#C2552D` |
| D15 | Web instalable primero | Sin recordatorios confiables al principio |
| D16 | La IA para cargar comidas entra en la etapa 2 | Interpreta el texto y la persona confirma. Los números salen siempre de la tabla |
| D17 | Energía se registra, sin sugerencias por ahora | La evidencia reunida es un borrador sin verificar |

## 3. Etapas

### Etapa 1. Hoy
Alta en Guarnold ID, catálogo, comidas habituales, estimación rápida, objetivos a mano y cierre del día con sensaciones y sueño.

**Lista cuando** el owner registra 7 días seguidos, con al menos 5 completos.

### Etapa 2. Semana y citas
Plan semanal (copiar, duplicar y mover, sin arrastrar), confirmación de lo planeado, eventos con criterios, sugerencias,
«¿cómo salió?» y carga por texto con IA.

**Lista cuando** confirmar una comida planeada lleva un toque.

### Etapa 3. Cocina
Recetas, tandas, sobras y lista de compras que se tacha sin conexión.

**Lista cuando** regenerar la lista conserva lo tachado, y tachar sin conexión no pierde ni duplica nada.

### Etapa 4. Patrones
Comparaciones del tipo «coincidió con» y micronutrientes (fibra, sodio, calcio y hierro) en promedio semanal.

**Lista cuando** no muestra ninguna comparación con menos de 28 días completos o menos de 8 casos por grupo.

## 4. Fuera de alcance

Código de barras, app Android, recordatorios, recetas o planes compartidos, asistente que calcula calorías por peso y altura, y
lectura de datos de GuarNote.

## 5. Abierto

- **Copia diaria de la base**: tarea del hub para todo el proyecto Supabase. Falta medir cuánto pesa, porque el plan gratis
  incluye 5 GB de salida por mes. Tiene que estar resuelta antes de cargar datos reales.

## Bitácora de estado

- 2026-12-26 — Vigente. Alcance aprobado por el owner; repo creado sin funciones.
- 2026-12-27 — Etapa 1 programada y probada en local (unitarias, integración y navegador), con un catálogo piloto de 30 alimentos. No
  está lista: faltan publicarla ([docs/publicacion.md](../docs/publicacion.md)), completar el catálogo y los 7 días de uso del owner.
- 2026-12-28 — Decisiones del owner: la etapa 2 se programa sin esperar los 7 días de uso de la etapa 1; el catálogo lo propone una IA, lo
  controla otra más reglas fijas, y el owner ve solo los dudosos; los datos de quien pierde el acceso quedan guardados y se los pide al
  owner.
- 2026-12-28 — Etapa 2 programada y probada en local, salvo la carga por texto con IA, que espera la elección de proveedor y costo. Catálogo en
  319 alimentos, con 26 dudosos para el owner ([docs/catalogo.md](../docs/catalogo.md)).
- 2026-12-28 — Etapa 2 completa y probada en local, con la IA simulada: cada persona carga su propia clave (OpenRouter, Gemini, Claude o
  Grok) y elige sus modelos. Catálogo en 326 alimentos: 16 con etiqueta argentina y 15 sin revisar. El owner autorizó pasarla a `main`.
  Falta probarla con una IA real, en un teléfono y publicada.
- 2027-01-01 — Decisiones del owner para la etapa 3: «Cociné esto» crea una tanda con sus porciones, que se planean o registran con un toque
  y se ajustan si las comió otra persona o se tiraron; la lista compra las recetas enteras una sola vez y las habituales para una
  persona, con cualquier cantidad corregible; lo cocido se pasa a crudo con una equivalencia por alimento, y sin dato se avisa que
  el peso es cocido; sin señal la app abre y deja usar la lista, y en el dispositivo se guarda solo la lista. Etapa 3 programada y
  en `dev`, pendiente de pasar a `main` y de uso real.
- 2027-01-02 — Etapa 3 en `main` (PR #5) y sus dos migraciones en producción. El owner decidió que la lista descuente de lo comprado lo
  ya usado (#2027-1146), y que el progreso corporal (peso, medidas, grasa y músculo; sin fotos) vaya antes que la etapa 4 (#2027-1140).
