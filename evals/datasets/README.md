# evals/datasets

Conjuntos de prueba (golden sets) sintéticos y versionados.
- `preguntas-padres.jsonl`: 40 preguntas etiquetadas por intención; calibran el umbral de Jev (etapa E).
- `evaluacion-agente.jsonl`: 40 casos para evaluar el agente de punta a punta (etapa I). Formato y scorers en `../README.md`.
  Su hash va en cada corrida de MLflow (`dataset_hash`); si cambia el archivo, cambia el hash y las corridas dejan de ser comparables.
  Pendiente de una v2 tras la primera corrida: `t04` debe exigir «no se crea propuesta» y no «llama `solicitar_justificacion`».
