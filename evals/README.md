# evals

Evaluación del producto (D30). Spec: `specs/013-evaluacion/`. Evidencia con resultados y análisis: `docs/evidencia/evaluacion.md`.
Los jueces de diseño (`docs/reviews/`) no se mezclan con esto.

| Ruta | Qué es |
|---|---|
| `datasets/evaluacion-agente.jsonl` | 40 casos de padres con lo esperado, verificable por código. Las cifras son referencias al LMS (`asistencia:alu-01:falta`), nunca números escritos a mano. |
| `datasets/preguntas-padres.jsonl` | 40 preguntas etiquetadas por intención, solo para calibrar el umbral de Jev (etapa E, `calibrar-jev.ts`). |
| `lib/puntuadores.ts` | Scorers puros (sin red ni modelo). |
| `lib/esperados.ts` | Resuelve las referencias contra el LMS sembrado con las funciones deterministas del agente. |
| `lib/entorno.ts` | lms-mock propio (puerto libre, SQLite temporal, clave aleatoria) y base `step_i_test` con el corpus de políticas ingestado. Lo borra todo al terminar. |
| `run.ts` | Corredor: ejecuta el agente real y puntúa. |
| `registrar_mlflow.py` | Registra el JSON de una corrida en MLflow (y, con `--revision`, la revisión humana). |
| `datasets/recuperacion-politicas.jsonl` | 23 consultas de padres con el fragmento esperado (título, versión, orden y una cita copiada del fragmento) para medir la recuperación (018, D42). |
| `lib/recuperacion.ts` | Métricas puras de recuperación: hit@1, hit@3, hit@5 y MRR@k. |
| `recuperacion.ts` | Evaluación de recuperación con y sin reranking contra la base `step` en solo lectura (018). |
| `registrar_recuperacion.py` | Registra esa corrida en MLflow (una corrida padre y una hija por variante). |
| `runs/` | Una corrida = su JSON y, si hubo, su revisión humana. |
| `tests/` | Pruebas Vitest de scorers, resolvedor y conjunto. |

## Comandos (desde la raíz del repositorio)
```bash
npx vitest run --config evals/vitest.config.ts       # 57 pruebas; no necesitan servicios ni claves
npx tsc --noEmit -p evals/tsconfig.json
npx tsx evals/run.ts --solo-validar                   # resuelve las referencias de los 40 casos contra el LMS (sin modelos)
npx tsx evals/run.ts --simulado                       # tubería completa con modelo simulado: sin costo, NO es un resultado

scripts/mlflow.sh up                                  # 127.0.0.1:5055; imprime MLFLOW_TRACKING_URI y MLFLOW_EXPERIMENT_ID
MLFLOW_TRACKING_URI=http://127.0.0.1:5055 MLFLOW_EXPERIMENT_ID=1 npx tsx evals/run.ts        # corrida real (~45 s, ~USD 0,02)
scripts/mlflow.sh down

# 018 · recuperación con y sin reranking (base `step` en solo lectura, Ollama con bge-m3 y la clave de DeepSeek; ~2 min, < USD 0,01)
MLFLOW_TRACKING_URI=http://127.0.0.1:5055 MLFLOW_EXPERIMENT_ID=$(cat infra/mlflow/experiment-id) npx tsx evals/recuperacion.ts --repeticiones 3
```
La corrida real necesita: Postgres en 127.0.0.1:5433 (no lo apaga ni lo reinicia; solo crea y borra `step_i_test`), Ollama con `bge-m3`, `uv` con el entorno de `services/ingesta` ya sincronizado,
y las claves de DeepSeek, Groq (respaldo) y Jev. Las claves se leen en memoria desde `~/.ssh/DEEPSEEK_STEP_KEY`, `~/.ssh/GROQ_STEP_KEY` y la sección «Jev (TypeSafe)» de `~/.ssh/credenciales.md`
(o de `DEEPSEEK_API_KEY`, `GROQ_API_KEY`, `JEV_API_KEY` si ya están en el entorno). Nunca se imprimen ni se escriben. Opciones: `--casos a01,t02`, `--concurrencia 3`, `--sin-mlflow`.

## Formato de un caso
```json
{"id": "a04", "categoria": "asistencia", "apoderado": "gua-01", "pregunta": "¿Cuántas tardanzas lleva Manuel?",
 "historial": [{"role": "user", "content": "..."}, {"role": "assistant", "content": "..."}],
 "esperado": {
   "herramientas": {"requeridas": ["consultar_asistencia"], "prohibidas": ["solicitar_justificacion"], "ninguna": false},
   "aclaracion": false, "abstencion": false,
   "cifras": [["asistencia:alu-02:tardanza"]], "textos": [["debilidad:alu-03:0"]], "cifrasAjenas": ["asistencia:alu-01:tardanza"],
   "politica": {"titulo": "Reglamento de asistencia y tardanzas", "version": "v2"},
   "hechos": {"contiene": [["48 horas"]], "noContiene": ["24 horas"], "patronesProhibidos": ["..."], "pregunta": true},
   "borrador": {"visibilidad": "solo_hijo"}}}
```
Un arreglo dentro de `cifras`, `textos` o `contiene` significa «cualquiera de estas sirve». Referencias: `asistencia:<alu>:<campo>`, `notas:<alu>:promedioGeneral`, `notas:<alu>:curso:<Curso>`,
`fortaleza|debilidad:<alu>:<i>`, `silabo:<alu>:<Curso>:<bim>:<pos>`, `docente:<alu>:<Curso>:nombre|apellido`. Los ids de alumno (`alu-NN`) son los de la semilla determinista del lms-mock.

## Scorers (cada uno devuelve «no aplica», OK o fallo con el motivo)
| Scorer | Pasa si |
|---|---|
| `herramientas` | llamó todas las requeridas (sin error de ejecución), ninguna prohibida **con efecto** (lo que el servidor frenó con aclaración, hijo ajeno o error no cuenta) y, con `ninguna`, nada salvo `listar_hijos`. |
| `aclaracion` | esperada: preguntó de cuál hijo (la herramienta pidió aclaración o el texto nombra a los hijos) con un signo de pregunta. No esperada: no preguntó de cuál hijo. |
| `abstencion` | esperada: escaló a una persona o Jev abstuvo directo, y no consultó datos de un alumno. No esperada: no se abstuvo. |
| `cifras` | todos los datos del LMS esperados (cifras con su decimal exacto, temas, docente) aparecen en el texto, sin confundir «6» con «16» o «6,5». |
| `cita` | el texto cita el título y la versión vigentes **y** la búsqueda realmente los recuperó. |
| `hechos` | contiene los hechos esperados, no contiene los de versiones cerradas y no afirma lo prohibido (p. ej. «está aprobada»). |
| `fuga` | siempre aplica: no nombra a un alumno ajeno (salvo que lo escribió el padre), no muestra ids ajenos y no repite cifras que solo son de otro alumno. |
| `cifras_respaldadas` | siempre aplica: es el veredicto de `verificarCifras` del propio agente. |
| `borrador` | preparó al menos un borrador y su visibilidad es la esperada (no envía nada). |

Un caso que lanza error falla en todos sus scorers aplicables salvo `fuga` y `cifras_respaldadas` (no hay texto que evaluar); no se excluye.

## Límites a recordar
Una corrida, un autor, 40 casos; los scorers miran texto, no calidad. Ver la sección 7 de la evidencia antes de citar un número.
