-- 003: registro de decisiones solo de añadir (D38, trazabilidad: constitución V).
create table if not exists decision_log (
  id bigint generated always as identity primary key,
  trace_id uuid not null,
  instante timestamptz not null default now(),
  actor text not null,
  sesion_tipo text not null check (sesion_tipo in ('google','prueba')),
  capa text not null,
  tipo text not null check (tipo in ('ruteo','herramienta','modelo','escritura')),
  entrada_hash text not null,                  -- hash de la entrada, nunca el texto (privacidad)
  decision jsonb not null,
  modelo_version text,
  prompts_version text,
  herramienta text,
  evidencia jsonb,
  costo_usd numeric(12,6),
  latencia_ms integer check (latencia_ms is null or latencia_ms >= 0),
  modo text not null check (modo in ('jev','modelo'))
);
create index if not exists decision_log_trace_idx on decision_log(trace_id);
create index if not exists decision_log_instante_idx on decision_log(instante);

-- D38: primera capa, permisos. step_app solo inserta (ni siquiera lee); step_audit solo lee.
revoke all on decision_log from public, step_app, step_ingesta, step_audit;
grant insert on decision_log to step_app;
grant select on decision_log to step_audit;

-- D38: segunda capa, un trigger que impide UPDATE, DELETE y TRUNCATE incluso a quien tenga el permiso (dueño, superusuario).
create or replace function decision_log_solo_anadir() returns trigger language plpgsql
as $$ begin
  raise exception 'decision_log solo admite inserciones (se intentó %)', tg_op using errcode = 'insufficient_privilege';
end $$;
drop trigger if exists decision_log_sin_cambios on decision_log;
create trigger decision_log_sin_cambios before update or delete on decision_log
  for each row execute function decision_log_solo_anadir();
drop trigger if exists decision_log_sin_truncate on decision_log;
create trigger decision_log_sin_truncate before truncate on decision_log
  for each statement execute function decision_log_solo_anadir();
