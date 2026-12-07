# src/modules/intent-router

Enrutador de intenciones con Jev (TypeSafe). Spec: `specs/009-jev-y-trazas/`. Expone solo `index.ts`.

- `crearClienteJev` / `clienteJevDesdeEntorno` (`JEV_API_KEY`, opcional `JEV_BASE_URL`): `POST /v1/systemone`, modelo `jev-latest`, pregunta `choice` con las
  definiciones de TODAS las categorías (`INTENCIONES`) en los criterios. Zod en la respuesta; errores `ErrorJev` (`red`, `tiempo`, `http`, `contrato`, `configuracion`)
  que nunca llevan la clave ni el cuerpo de la respuesta.
- `crearEnrutador({ jev, umbral = 0.8, timeoutMs = 3000 })` devuelve una `DecisionRuta`: `modo: 'jev'` con `intencion` si la probabilidad llega al umbral;
  `modo: 'modelo'` con motivo `bajo_umbral`, `caida_jev` o `categoria_desconocida` si no. Jev solo clasifica: no genera texto, no decide el alumno y no escribe.
- Qué hace el agente con la decisión (mapa intención -> herramientas, abstención directa de `fuera_de_alcance`) vive en `modules/agent/intenciones.ts`.
- Calibración: `evals/calibrar-jev.ts` con `evals/datasets/preguntas-padres.jsonl` (llamadas reales a Jev).
