---
name: qa-step-visual
description: Revisa el aspecto del portal STEP a 390 y 1440 px con los criterios del proyecto (docs/diseno.md, contraste AA, áreas táctiles de 44 px, foco visible, español neutro con tuteo y sin voseo) y deja evidencia por criterio. Usar después de tocar páginas o componentes, antes de pedir un juez de diseño, o cuando tiente aprobar una pantalla solo porque la captura «se ve bien».
---

# qa-step-visual — evidencia visual por criterio, sin veredicto de una sola mirada

Una captura mirada por un modelo es una opinión (asesora). Cada criterio se apoya primero en una medición del DOM o del CSS;
la mirada queda como nota y la decisión final es de Manu o de un juez con rúbrica (`juez-step`).

## Capturas
- El recorrido ya las deja a 1440 y 390 px: `npx playwright test tests/e2e/recorrido.spec.ts` → `docs/evidencia/capturas/<pantalla>-<ancho>.png`.
- Del demo vivo, con navegador headless propio y la puerta de pruebas (sin reiniciar nada), las páginas: inicio (`/`), asistente (`/chat`),
  `/solicitudes`, `/secretaria`, `/entrar`, 404 y error. Página completa a 390×844 y 1440×900.

## Criterios y su oráculo
| Criterio | Oráculo determinista | Fuente |
|---|---|---|
| Contraste AA | pares de color calculados con la fórmula de luminancia (texto ≥ 4,5:1; no texto ≥ 3:1); un color nuevo que no esté en la tabla es un hallazgo | `docs/diseno.md` § Contrastes |
| Áreas táctiles | todo `button`, `a` y `input` visible mide ≥ 44 px de alto a 390 px (`getBoundingClientRect`) | `docs/diseno.md` § Accesibilidad |
| Sin desborde | `document.documentElement.scrollWidth <= innerWidth` a 390 px | — |
| Foco visible | Tab recorre los controles y cada uno muestra el contorno de 3 px | `docs/diseno.md` |
| No depende del color | fichas con número, «–» o «X» y nombre accesible completo | spec 015 |
| Nada en 11 px | ningún texto con `font-size` < 12 px | juez 1, cambio 6 |
| Tono | sin voseo ni «usted»: `grep -rnE "\b(tenés|podés|querés|sabés|hacé|mirá|vos)\b|\busted\b" src/app src/components` vacío | `docs/diseno.md` § Tono |
| Marca propia | ningún logo, nombre ni texto de una institución real; ningún correo ni nombre real en pantalla | D36, `docs/diseno.md` |
| Estados | carga, vacío, error y acceso denegado existen y se ven | `docs/diseno.md` § Estados |

## Salida
Por pantalla y ancho: `{criterio, evidencia, oraculo: "dom" | "css" | "grep" | "mirada", estado: "cumple" | "no_cumple" | "asesor"}`.
Lo que solo se vio en la captura va como `asesor` con la nota «requiere confirmación humana». Guarda la tabla y las rutas de las
capturas en `docs/evidencia/` con la hora de `TZ=America/Lima date`. Si toca rediseño, sigue con `juez-step` y deja el antes y el después
en `docs/reviews/capturas/`.

## Señales de alarma
- Un `cumple` cuyo único oráculo es la mirada.
- Capturas solo a 1440 px: casi todos los padres entran desde el celular.
- Un color nuevo en `src/app/globals.css` sin su fila en la tabla de contrastes.
