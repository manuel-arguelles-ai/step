"""Registra en MLflow el resultado de evals/run.ts (D30): parámetros, una métrica por scorer, métricas de costo y latencia, y el detalle por caso como artefacto.
Uso: MLFLOW_TRACKING_URI=http://127.0.0.1:5055 python evals/registrar_mlflow.py evals/runs/evaluacion-....json
Corre con el entorno de ~/lab/mlflow-smoke (MLflow 3.18). No lee ninguna clave."""
import json
import os
import sys
from pathlib import Path

import mlflow

# Uso con revisión humana: ... evaluacion-X.json --revision evaluacion-X.revision.json  (añade métricas revisado_* a la corrida ya registrada)
ruta = Path(sys.argv[1])
datos = json.loads(ruta.read_text(encoding="utf-8"))
p, a = datos["parametros"], datos["agregados"]
rev = None
if "--revision" in sys.argv:
    rev_ruta = Path(sys.argv[sys.argv.index("--revision") + 1])
    rev = json.loads(rev_ruta.read_text(encoding="utf-8"))

mlflow.set_tracking_uri(os.environ["MLFLOW_TRACKING_URI"])
exp_id = os.environ.get("MLFLOW_EXPERIMENT_ID")
if exp_id:
    mlflow.set_experiment(experiment_id=exp_id)
else:
    mlflow.set_experiment("step-agente")

if rev:
    # Revisión humana: reclasifica los fallos que son de la medición y deja los del agente. Se registra en la MISMA corrida.
    reclas = [d for d in rev["decisiones"] if d["reclasifica"]]
    por_caso = {r["id"]: r for r in datos["resultados"]}
    with mlflow.start_run(run_id=rev["mlflowRunId"]):
        aprobados = a["aprobados"]
        for s_, r in a["porScorer"].items():
            n_rec = sum(1 for d in reclas if d["scorer"] == s_)
            if r["aplicados"]:
                mlflow.log_metric(f"revisado_scorer_{s_}", round((r["ok"] + n_rec) / r["aplicados"], 3))
        # un caso pasa a aprobado solo si TODOS sus fallos fueron reclasificados
        casos_rec = 0
        for cid, r in por_caso.items():
            if r["aprobado"]:
                continue
            fallidos = {s_ for s_, x in r["puntajes"].items() if x and not x["ok"]}
            resueltos = {d["scorer"] for d in reclas if d["caso"] == cid}
            if fallidos and fallidos <= resueltos:
                casos_rec += 1
        mlflow.log_metrics({"revisado_casos_aprobados": aprobados + casos_rec, "revisado_tasa_casos_aprobados": round((aprobados + casos_rec) / a["casos"], 3), "fallos_reclasificados": len(reclas)})
        mlflow.set_tag("revision_humana", "si")
        mlflow.log_artifact(str(rev_ruta), artifact_path="resultados")
        print(f"MLFLOW_RUN_ID={rev['mlflowRunId']} revisado_casos_aprobados={aprobados + casos_rec}/{a['casos']}")
    sys.exit(0)

nombre = f"evaluacion-{p['modo']}-{datos['fecha'][:19].replace(':', '-')}"
with mlflow.start_run(run_name=nombre) as run:
    mlflow.set_tags({"etapa": "I", "tipo": "evaluacion-producto", "modo": p["modo"], "spec": "013-evaluacion"})
    mlflow.log_params({k: str(v) for k, v in p.items()})
    for s, r in a["porScorer"].items():
        if r["tasa"] is not None:
            mlflow.log_metric(f"scorer_{s}", r["tasa"])
        mlflow.log_metric(f"scorer_{s}_aplicados", r["aplicados"])
    mlflow.log_metrics({
        "casos": a["casos"], "casos_aprobados": a["aprobados"], "tasa_casos_aprobados": a["tasaAprobados"], "errores": a["errores"],
        "jev_resueltos": a["jev"]["resueltosPorJev"], "jev_abstenciones_directas": a["jev"]["abstencionesDirectas"],
        "latencia_p50_ms": a["latencia"]["p50"], "latencia_p95_ms": a["latencia"]["p95"],
        "tokens_entrada": a["tokensEntrada"], "tokens_salida": a["tokensSalida"], "respaldos_groq": a["respaldosGroq"],
    })
    if a["costoUsd"] is not None:
        mlflow.log_metric("costo_usd_estimado", a["costoUsd"])
    for k, v in a["porCategoria"].items():
        mlflow.log_metric(f"categoria_{k}_aprobados", v["aprobados"])
    mlflow.log_artifact(str(ruta), artifact_path="resultados")
    filas = [{
        "id": r["id"], "categoria": r["categoria"], "pregunta": r["pregunta"], "aprobado": r["aprobado"],
        "scorers_fallidos": ",".join(s for s, x in r["puntajes"].items() if x and not x["ok"]),
        "detalle_fallos": " | ".join(f"{s}: {x['detalle']}" for s, x in r["puntajes"].items() if x and not x["ok"]),
        "herramientas": ",".join(h["nombre"] for h in r["herramientas"]), "ruta": (r.get("ruta") or {}).get("intencion", ""),
        "latencia_ms": r["latenciaMs"], "trace_id": r["traceId"], "respuesta": r["texto"],
    } for r in datos["resultados"]]
    mlflow.log_table(data={k: [f[k] for f in filas] for k in filas[0]}, artifact_file="resultados/casos.json")
    base = os.environ["MLFLOW_TRACKING_URI"].rstrip("/")
    print(f"MLFLOW_RUN_ID={run.info.run_id}")
    print(f"MLFLOW_RUN_URL={base}/#/experiments/{run.info.experiment_id}/runs/{run.info.run_id}")
