# Evidencia · spec 015 R13 (ronda 2 de jueces padres) · 27-nov-2026 11:55

- Rojo: `npx vitest run tests/unit/libreta.test.ts` → 6 fallas R13 (fraseSimple, desglose, faltasDetalle, promedioGeneral, tendenciaDetalle, motivo) antes de implementar.
- Verde: libreta 25/25; raíz 411 pasan + 5 saltadas; `npx tsc --noEmit` limpio.
- e2e (`npx playwright test`, servidor propio en 3210): 3 pasan, 13 saltadas (requieren claves). El recorrido usa «Justificar faltas (N)» y pide la falta por el chat.
- Visual: capturas 1440 y 390 del portal vivo (sin desborde: scrollWidth 390). Las capturas tienen nombres de la persona local y no se versionan (`.qa/libreta-r13/`).
