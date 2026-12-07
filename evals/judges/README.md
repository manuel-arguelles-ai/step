# evals/judges

Hoy la evaluación del producto **no usa jueces con modelo**: los nueve scorers son deterministas y viven en código, en
[`evals/lib/puntuadores.ts`](../lib/puntuadores.ts) (con sus pruebas en `evals/tests/puntuadores.test.ts`). Dan el mismo resultado en cada
corrida, y los fallos se revisan a mano (`evals/runs/*.revision.json`). Qué mide cada scorer y la primera corrida:
[`docs/evidencia/evaluacion.md`](../../docs/evidencia/evaluacion.md).

Siguiente fase (D30): un juez con modelo para lo que un scorer determinista no mide bien (tono, claridad de una abstención), calibrado
contra esas revisiones humanas antes de confiar en él. Las revisiones de diseño por jueces no van aquí: están en `docs/reviews/`.
