# Diseño del portal STEP (etapa D)

Marca propia: STEP, sin logos, nombres ni textos de ninguna institución real. Público: padres y madres peruanos, muchos desde el celular.
Sensación buscada: institución educativa seria y cálida (confianza, claridad, calidez); ni juguete ni banco.

## Restricciones elegidas
1. **Tipografía:** Plus Jakarta Sans (Google Fonts, autoalojada por `next/font`). Descarté Inter: es la opción por defecto de casi todo
   y aquí quería una sans geométrica con algo más de carácter en las cifras grandes. Pesos 400 a 800; cifras con `tabular-nums`.
2. **Paleta:** azul institucional profundo como primario (confianza), dorado como acento para la llamada a la acción y los logros
   (el peldaño más alto de la marca), neutros cálidos de papel para el fondo (calidez, no blanco de banco) y verde, ámbar y rojo
   sobrios para la asistencia. Tokens en `src/app/globals.css` (`@theme` de Tailwind 4).
3. **Layout:** tarjetas por hijo; una sola columna en móvil y dos en escritorio cuando hay dos hijos. El chat ocupa la altura de la
   pantalla con la caja de texto fija abajo, como una conversación.
4. **Tono:** tuteo en todo el portal (no se mezcla con usted), español neutro, sin voseo. Frases cortas que dicen qué pasa y qué sigue
   («Queda pendiente hasta que secretaría la revise»).

**Momento propio:** la marca son tres peldaños que suben, el último dorado (STEP = paso a paso).

**Libreta de un vistazo (spec 015, 27-nov):** el inicio pasó de tarjetas con la franja de asistencia del mes a una libreta: una fila por
curso con sus 5 últimas evaluaciones como fichas (como los resultados recientes de un equipo). La franja diaria salió porque los jueces
padres pidieron «basta % y barra»; la asistencia queda como porcentaje del año con barra y faltas rotuladas por periodo.
Fichas (`src/components/ficha-estilo.ts`): nota 0-10 fondo rojo claro, 11-13 ámbar («aprueba raspando»), 14-16 verde claro, 17-20 verde
intenso con número blanco; «–» gris si no rindió y estaba justificado, con borde punteado si la justificación está en revisión y con borde
ámbar si es una práctica sin justificar; «X» roja sólida con letra blanca si faltó a un examen sin justificar (no se confunde con una nota
roja, que es fondo claro). Leyenda con palabras siempre visible encima de la libreta. En el celular, un hijo a la vez (selector arriba, sin
JavaScript); desde 1024 px, los dos lado a lado.

## Contrastes medidos (WCAG 2.2, fórmula de luminancia relativa)
| Par | Colores | Contraste | Resultado |
|---|---|---|---|
| Texto principal | `#1F2430` sobre `#FAF7F2` | 14.52:1 | AA (texto, mínimo 4.5) |
| Texto principal / superficie | `#1F2430` sobre `#FFFFFF` | 15.52:1 | AA (texto, mínimo 4.5) |
| Texto secundario / papel | `#5B6170` sobre `#FAF7F2` | 5.80:1 | AA (texto, mínimo 4.5) |
| Blanco / azul 700 (botón primario) | `#FFFFFF` sobre `#1B3A6B` | 11.27:1 | AA (texto, mínimo 4.5) |
| Azul 700 / papel (títulos, foco) | `#1B3A6B` sobre `#FAF7F2` | 10.54:1 | AA (texto, mínimo 4.5) |
| Azul 800 / blanco (cifras) | `#142C52` sobre `#FFFFFF` | 13.89:1 | AA (texto, mínimo 4.5) |
| Tinta / oro 500 (llamada a la acción) | `#2A1F05` sobre `#E0A526` | 7.39:1 | AA (texto, mínimo 4.5) |
| Tinta / oro 300 (hover) | `#2A1F05` sobre `#F2C25B` | 9.75:1 | AA (texto, mínimo 4.5) |
| Oro 300 / azul 700 (iniciales) | `#F2C25B` sobre `#1B3A6B` | 6.78:1 | AA (texto, mínimo 4.5) |
| Oro texto / oro 100 (avisos, «Sesión de prueba») | `#6E4A0E` sobre `#FCF1DC` | 7.08:1 | AA (texto, mínimo 4.5) |
| OK texto / OK suave | `#1E5E3A` sobre `#E6F2EA` | 6.72:1 | AA (texto, mínimo 4.5) |
| Error texto / error suave | `#8E2A22` sobre `#FBE9E7` | 7.15:1 | AA (texto, mínimo 4.5) |
| Azul 700 / azul 100 (insignia) | `#1B3A6B` sobre `#E8EEF7` | 9.66:1 | AA (texto, mínimo 4.5) |
| Blanco / verde (botón Aprobar) | `#FFFFFF` sobre `#2F7D4F` | 5.04:1 | AA (texto, mínimo 4.5) |
| Error texto / blanco (Rechazar) | `#8E2A22` sobre `#FFFFFF` | 8.39:1 | AA (texto, mínimo 4.5) |
| Día presente / blanco | `#2F7D4F` sobre `#FFFFFF` | 5.04:1 | AA (no texto, mínimo 3.0) |
| Día tardanza / blanco | `#A8741A` sobre `#FFFFFF` | 4.06:1 | AA (no texto, mínimo 3.0) |
| Día falta / blanco | `#B3392F` sobre `#FFFFFF` | 5.93:1 | AA (no texto, mínimo 3.0) |
| Día justificada / blanco | `#5B6B85` sobre `#FFFFFF` | 5.40:1 | AA (no texto, mínimo 3.0) |
| Foco (contorno azul 700) / blanco | `#1B3A6B` sobre `#FFFFFF` | 11.27:1 | AA (no texto, mínimo 3.0) |
| Ficha «–» / gris de ficha | `#5B6170` sobre `#ECE8E1` | 5.07:1 | AA (texto, mínimo 4.5) |
| Ficha «X» / rojo sólido | `#FFFFFF` sobre `#B3392F` | 5.93:1 | AA (texto, mínimo 4.5) |
| Ficha 17-20 / verde intenso | `#FFFFFF` sobre `#2F7D4F` | 5.04:1 | AA (texto, mínimo 4.5) |
| Ficha 0-10 / rojo claro | `#8E2A22` sobre `#FBE9E7` | 7.15:1 | AA (texto, mínimo 4.5) |
| Ficha 11-13 / ámbar claro | `#6E4A0E` sobre `#FCF1DC` | 7.08:1 | AA (texto, mínimo 4.5) |
| Ficha 14-16 / verde claro | `#1E5E3A` sobre `#E6F2EA` | 6.72:1 | AA (texto, mínimo 4.5) |
| Borde de alerta / gris de ficha | `#A8741A` sobre `#ECE8E1` | 3.32:1 | AA (no texto, mínimo 3.0) |
| Borde punteado «en revisión» / gris de ficha | `#5B6B85` sobre `#ECE8E1` | 4.42:1 | AA (no texto, mínimo 3.0) |

## Accesibilidad aplicada
- Foco visible en todo control (`:focus-visible`, contorno azul de 3 px con separación).
- Controles de al menos 44 px de alto en móvil (`min-h-11`); etiquetas en todos los campos (las que no se ven van como `sr-only`).
- El chat anuncia los mensajes nuevos (`aria-live="polite"`); los errores usan `role="alert"` y las confirmaciones `role="status"`.
- Las fichas de la libreta no dependen del color: llevan número, «–» o «X», y cada una es un botón de 44 px con su texto completo («Examen: Logaritmos, miércoles, 18 de noviembre: no la rindió, falta sin justificar»). El detalle va en un `<dialog>` nativo (foco atrapado, Esc cierra).
- `prefers-reduced-motion` apaga las animaciones (puntos de «escribiendo» y esqueletos de carga).

## Estados cuidados
Carga (esqueletos con la forma de las tarjetas; «Consultando…» con los pasos del asistente en vivo), vacío (sin hijos vinculados, sin
solicitudes, sin pendientes en secretaría), error (página de error con reintento; error del chat con «Intentar de nuevo»; tarjeta de un
hijo cuando el LMS no responde) y acceso denegado amable para un correo de Google que no es de un apoderado.

## Límites conocidos
- Solo tema claro: no implementé modo oscuro.
- Este documento no incluye una auditoría completa (heurísticas de Nielsen, CWV): las revisiones de diseño de la etapa están en
  `docs/reviews/`. La verificación de este documento son las capturas de 390 y 1440 px en `docs/evidencia/capturas/`.
