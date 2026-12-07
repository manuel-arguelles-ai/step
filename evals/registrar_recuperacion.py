"""Registra en MLflow la evaluación de recuperación de evals/recuperacion.ts (018, D42): una corrida padre con los parámetros y,
dentro, una corrida hija por variante (ninguno, llm-listwise#n) con hit@1, hit@3, hit@5, MRR@5, latencia, degradados y costo.
Uso: MLFLOW_TRACKING_URI=http://127.0.0.1:5055 python evals/registrar_recuperacion.py evals/runs/recuperacion-....json
Corre con el entorno de ~/lab/mlflow-smoke (MLflow 3.18). No lee ninguna clave."""
import json
import os
import sys
from pathlib import Path

import mlflow

ruta = Path(sys.argv[1])
datos = json.loads(ruta.read_text(encoding="utf-8"))
p = datos["parametros"]

mlflow.set_tracking_uri(os.environ["MLFLOW_TRACKING_URI"])
exp_id = os.environ.get("MLFLOW_EXPERIMENT_ID")
if exp_id:
    mlflow.set_experiment(experiment_id=exp_id)
else:
    mlflow.set_experiment("step-agente")

with mlflow.start_run(run_name=f"recuperacion-{datos['fecha'][:19].replace(':', '-')}") as padre:
    mlflow.set_tags({"tipo": "evaluacion-recuperacion", "spec": "018-reranking", "decision": "D42"})
    mlflow.log_params({k: str(v) for k, v in p.items()})
    mlflow.log_metric("techo_hit_en_candidatos", datos["techo"]["hitEnCandidatos"])
    for r in datos["resultados"]:
        a = r["agregado"]
        with mlflow.start_run(run_name=f"{r['corrida']}#{r['repeticion']}", nested=True):
            mlflow.set_tags({"reranker": r["corrida"], "modelo": r["modelo"]})
            mlflow.log_params({"reranker": r["corrida"], "repeticion": r["repeticion"], "candidatos": r["candidatos"], "k": r["k"]})
            metricas = {
                "hit_1": a["hit1"], "hit_3": a["hit3"], "hit_5": a["hit5"], "mrr_5": a["mrr"], "doc_hit_1": a["docHit1"],
                "latencia_p50_ms": a["latenciaP50Ms"], "latencia_p95_ms": a["latenciaP95Ms"],
                "rerank_p50_ms": a["rerankP50Ms"], "rerank_p95_ms": a["rerankP95Ms"], "degradados": a["degradados"],
                "tokens_entrada": a["tokensEntrada"], "tokens_salida": a["tokensSalida"],
            }
            if a["costoUsd"] is not None:
                metricas["costo_usd_estimado"] = a["costoUsd"]
            mlflow.log_metrics(metricas)
    mlflow.log_artifact(str(ruta), artifact_path="resultados")
    print(f"MLFLOW_RUN_ID={padre.info.run_id}")
