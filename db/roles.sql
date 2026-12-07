-- Roles de D38. Se ejecuta como superusuario, es idempotente y NO lleva contraseñas:
-- en desarrollo el clúster usa trust; en producción las credenciales se fijan fuera del repositorio.
do $$
declare r text;
begin
  foreach r in array array['step_owner','step_app','step_ingesta','step_audit'] loop
    if not exists (select 1 from pg_roles where rolname = r) then
      execute format('create role %I login', r);
    end if;
    -- D38: ninguno es superusuario ni BYPASSRLS; así la RLS les aplica de verdad.
    execute format('alter role %I login nosuperuser nobypassrls nocreatedb nocreaterole noreplication', r);
  end loop;
end $$;

comment on role step_owner   is 'D38: dueño de las tablas; solo migraciones, nunca la aplicación';
comment on role step_app     is 'D38: rol de la aplicación; ni dueño, ni superusuario, ni BYPASSRLS';
comment on role step_ingesta is 'D38: escribe solo en documentos y fragmentos';
comment on role step_audit   is 'D38: solo lectura del registro de decisiones (y apoderados sin email)';
