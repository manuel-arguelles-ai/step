# Evidencia · 019 cola de peticiones al modelo

Spec: `specs/019-cola-modelo/`. Horas en America/Lima. Salidas reales, recortadas.

## Rojo 1 · 2026-11-27 09:55:37 (pruebas escritas, módulo inexistente)
```
$ npx vitest run --project unit tests/unit/cola.test.ts tests/unit/cola-carga.test.ts
 FAIL  |unit| tests/unit/cola.test.ts [ tests/unit/cola.test.ts ]
Error: Cannot find package '@/modules/cola' imported from .../tests/unit/cola.test.ts
 FAIL  |unit| tests/unit/cola-carga.test.ts
 Test Files  2 failed (2)
      Tests  no tests
```

## Rojo 2 · 2026-11-27 09:58:34 (módulo `cola` hecho, sin integrar en proveedores, Jev ni decision_log)
```
     × el cliente de Jev desde el entorno pasa por la cola (un 429 corto se reintenta)
     × el evento cola entra en decision_log con tipos que el CHECK de 003 admite (modelo, o ruteo/jev si es Jev)
 FAIL  ... modelosDesdeEntorno con turno: el 429 de DeepSeek se absorbe y queda como evento cola con el trace_id
AI_APICallError: Authentication Fails ...        ← sin el fetch con cola, la llamada salió al proveedor real con una clave falsa
 FAIL  ... el cliente de Jev desde el entorno pasa por la cola
ErrorJev: Jev respondió 429
 FAIL  ... el evento cola entra en decision_log ...
TypeError: Cannot read properties of undefined (reading 'actor')
      Tests  3 failed | 25 passed (28)
```
`tests/unit/cola-chat.test.ts` (recorrido por `responderChat`) se escribió después de integrar: corrió en verde directo, no tiene rojo propio.

## Verde · 2026-11-27 10:02:29
```
$ npx vitest run --project unit tests/unit/cola.test.ts tests/unit/cola-carga.test.ts tests/unit/cola-chat.test.ts --silent=false
[carga] sin cola: errores para el usuario=22/30, 429 del proveedor=22, 54 ms
[carga] con cola (rpm=8/ventana): errores para el usuario=0/30, 429 absorbidos=0, 3093 ms
[carga] con cola descalibrada (rpm=10 vs 8): errores para el usuario=0/30, 429 absorbidos=6, 3359 ms
 Test Files  3 passed (3)
      Tests  30 passed (30)
```

## Prueba de carga
Servidor HTTP local que imita a un proveedor: acepta 8 peticiones por ventana deslizante de 1 s y por encima responde 429 con
`retry-after-ms`/`retry-after`; 30 peticiones simultáneas. La ventana es de 1 s (y no 60) para que la prueba dure segundos; el limitador usa la misma.
Repetida 5 veces seguidas (10:03): con cola, 0/30 errores para el usuario en las 5 corridas de cada caso.

| Caso | Errores para el padre | 429 del proveedor | Duración |
|---|---:|---:|---:|
| Sin cola | 22/30 | 22 | 54 ms |
| Con cola calibrada (8 por ventana) | 0/30 | 0 a 3 (absorbidos) | 3,1-4,1 s |
| Con cola descalibrada (10 por ventana, 25 % de más) | 0/30 | 5-6 (absorbidos) | 3,4 s |

Aun calibrada aparecen algunos 429: el limitador cuenta al admitir y el servidor al recibir, y esa diferencia de milisegundos basta para que el
servidor vea 9 en su ventana. El reintento único con la espera que indica el proveedor los absorbe; por eso los defectos quedan por debajo del límite publicado.

## Humo real con DeepSeek · 2026-11-27 10:02:17
7 preguntas a la vez con `COLA_DEEPSEEK_CONCURRENCIA=2` (clave leída en el mismo comando, nunca impresa; costo: centavos).
```
$ DEEPSEEK_API_KEY=... npx vitest run tests/integration/humo-cola-deepseek.test.ts --silent=false
[humo-cola] 7 peticiones en 3831 ms; por petición (ms, con la espera): 790, 828, 1630, 1965, 2695, 2687, 3823
[humo-cola] decision_log ← tipo=modelo capa=modelo trace_id=50466600… latencia_ms=1622 decision={"evento":"cola","proveedor":"deepseek","motivo":"espera_cola","esperaMs":1622,"reintento":false}
[humo-cola] decision_log ← tipo=modelo capa=modelo trace_id=591c7817… latencia_ms=1960 decision={"evento":"cola","proveedor":"deepseek","motivo":"espera_cola","esperaMs":1960,"reintento":false}
[humo-cola] decision_log ← tipo=modelo capa=modelo trace_id=3936136a… latencia_ms=2681 decision={"evento":"cola","proveedor":"deepseek","motivo":"espera_cola","esperaMs":2681,"reintento":false}
      Tests  1 passed (1)
```
Las filas del humo se muestran con `eventoAFila` (la misma función que usa el registro real), sin insertarlas. La inserción real en
`decision_log` con el CHECK de 003 la cubre `tests/integration/jev-y-trazas.test.ts` («019: el evento cola…», verde).
Un primer intento con `maxOutputTokens: 20` falló la aserción de texto no vacío: el modelo gastó los 20 tokens razonando. Con 300, verde.

## Batería completa · 2026-11-27 10:04:31 (con la prueba del span y el humo, que se salta sin clave)
```
$ npx vitest run
 Test Files  29 passed | 3 skipped (32)
      Tests  405 passed | 5 skipped (410)
$ npx tsc --noEmit      → sin errores
```

## No verificado
- El aviso «En cola, enseguida te respondo…» en el navegador. El `next dev` de 3000 está en error de compilación por otra causa:
  `src/components/libreta.tsx` (cliente) importa `@/modules/portal`, cuyo índice arrastra `pg` (`Can't resolve 'fs'`). El aviso se probó
  en el stream de `responderChat` (`tests/unit/cola-chat.test.ts`), no renderizado.
- El span `cola.<proveedor>` en un MLflow real. Lo cubre una unitaria con un turno de traza falso (span `cola.deepseek` con `step.cola.*`), no una corrida contra MLflow.
- Con varias réplicas: la cola vive en memoria de un proceso (ver la limitación en `src/modules/cola/README.md`).
