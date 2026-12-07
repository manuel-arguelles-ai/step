-- 001: permisos base y funciones que leen el contexto de sesión (D38).
-- D38: nadie crea objetos en public salvo el dueño; la aplicación no puede crear tablas.
revoke create on schema public from public;
grant usage on schema public to step_app, step_ingesta, step_audit;

-- D38: solo los roles de step se conectan a esta base (la base se llama distinto en pruebas).
do $$ begin
  execute format('revoke connect on database %I from public', current_database());
  execute format('grant connect on database %I to step_app, step_ingesta, step_audit', current_database());
end $$;

-- D38: la aplicación fija el contexto con SET LOCAL en cada transacción; las políticas lo leen con
-- current_setting(..., true), que devuelve NULL si falta. Sin contexto ninguna política da paso (falla cerrado).
create or replace function app_rol() returns text language sql stable
as $$ select nullif(current_setting('app.rol', true), '') $$;
create or replace function app_apoderado_id() returns uuid language sql stable
as $$ select nullif(current_setting('app.apoderado_id', true), '')::uuid $$;
create or replace function app_docente_id() returns uuid language sql stable
as $$ select nullif(current_setting('app.docente_id', true), '')::uuid $$;
create or replace function app_sesion_tipo() returns text language sql stable
as $$ select nullif(current_setting('app.sesion_tipo', true), '') $$;
revoke all on function app_rol(), app_apoderado_id(), app_docente_id(), app_sesion_tipo() from public;
grant execute on function app_rol(), app_apoderado_id(), app_docente_id(), app_sesion_tipo() to step_app, step_ingesta, step_audit;

create or replace function tocar_actualizada_en() returns trigger language plpgsql
as $$ begin new.actualizada_en := now(); return new; end $$;
