---
name: qa-step-cobertura
description: Construye la matriz de cobertura de STEP, requisito (decisiones D01-D41 y specs/NNN) → prueba que lo cubre, con el estado sacado de las pruebas ejecutadas hoy, y lista los huecos. Usar antes de cerrar una etapa, al preparar una demostración, o cuando tiente decir «está cubierto» porque existe un archivo de prueba o porque una corrida anterior salió verde.
---

# qa-step-cobertura — qué requisito prueba qué, con números de hoy

La matriz decide qué falta construir o probar. Si dice «cubierta» sin que nada haya corrido, se deja de probar algo que falta.
**El estado sale de la corrida de hoy y de la tabla de abajo, no del criterio de quien la llena.**

## Correr
```bash
mkdir -p .qa
npx vitest run --project unit --reporter=json --outputFile=.qa/vitest-unit.json
npx vitest run --config evals/vitest.config.ts --reporter=json --outputFile=.qa/vitest-evals.json
uv run --python 3.12 python -I .claude/skills/qa-step-cobertura/matriz.py \
  --resultados .qa/vitest-unit.json --resultados .qa/vitest-evals.json --salida .qa/matriz.md
```
Si tienes tu propia base de pruebas, agrega más `--resultados` (por ejemplo `cd db && npx vitest run --reporter=json --outputFile=../.qa/db.json`).
No corras suites que crean bases compartidas (`step_test`, `step_c_test`, `step_d_test`, `step_f_test`) si otro agente las usa: quedan `sin_correr`.

## Enlaces requisito → prueba
- **Directo:** la prueba cita el ID (`D31`, `spec 015`) o la spec nombra el archivo de prueba en su `spec.md`, `plan.md` o `tasks.md`.
- **Manual:** el mapa `MANUAL` de `matriz.py`, para pruebas que cubren un requisito sin citarlo (por ejemplo D25 → pruebas del lms-mock).
  Solo se agrega una línea después de leer la prueba y comprobar que verifica el requisito.
- **Indirecto:** la prueba importa un módulo de `src/modules/` cuyo código cita la decisión. Es una señal débil y se reporta aparte.

## Tabla de decisión (única fuente del estado)
| Evidencia de hoy | Estado |
|---|---|
| Alguna prueba enlazada corrió en rojo | `falla` |
| Una prueba con enlace directo o manual corrió en verde | `cubierta` |
| Solo pruebas con enlace indirecto corrieron en verde | `indirecta` |
| Hay pruebas enlazadas pero ninguna corrió hoy | `sin_correr` |
| Decisión de proceso sin prueba posible (D09, D10, D11, D13, D14, D18) y nadie la cita | `fuera_de_pruebas` (con su motivo) |
| Nada la enlaza | `hueco` |

- El denominador es siempre 41 decisiones + las specs que existan; nunca «las que corrieron».
- `sin_correr` no lleva calificativos («cubierta sin verificar» no existe). Una cifra de otra corrida se cita con su fecha.
- El script falla (código 1) si un requisito falta o se repite, si un estado sale del vocabulario o si una fila cubierta no tiene evidencia.
  Pega su salida completa en el informe.

## Entregar
Guarda la cabecera, la lista de huecos y la comprobación mecánica, con la hora de `TZ=America/Lima date`, en `docs/evidencia/`.
Por cada hueco: qué prueba lo cubriría y en qué spec iría. Un hueco no se cierra en la matriz: se cierra con una prueba en rojo y luego en verde.

## Racionalizaciones que corta
| Excusa | Realidad |
|---|---|
| «La prueba existe, está cubierta» | Sin ejecución hoy es `sin_correr`. |
| «Ayer salió todo verde» | Es un dato con fecha, no el estado de hoy. |
| «Importa el módulo, así que la prueba la cubre» | Es `indirecta`: dice que algo de ese módulo se ejecutó, no que se comprobó la decisión. |
| «D12 no se puede probar» | Si se puede automatizar (Compose arriba y sano), es un hueco, no `fuera_de_pruebas`. |
