-- 002: apoderados, vínculos, solicitudes, chat. RLS + FORCE + CLS (D38).

create table if not exists apoderados (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  nombre text not null,
  lms_apoderado_ref text not null unique,       -- referencia al apoderado en el LMS (ADR 0001: solo se guarda la referencia)
  creado_en timestamptz not null default now()
);

-- Hoy un apoderado por alumno; la clave es (apoderado, alumno) para poder ampliar a varios apoderados por alumno.
create table if not exists apoderado_alumno (
  id uuid primary key default gen_random_uuid(),
  apoderado_id uuid not null references apoderados(id) on delete cascade,
  alumno_lms_ref text not null,
  parentesco text not null,
  permisos jsonb not null default '{}'::jsonb,  -- espacio para permisos por vínculo (p. ej. solo lectura de notas)
  creado_en timestamptz not null default now(),
  unique (apoderado_id, alumno_lms_ref)
);
create index if not exists apoderado_alumno_alumno_idx on apoderado_alumno(alumno_lms_ref);

create table if not exists docente_alumno (
  docente_id uuid not null,                     -- id del docente en el LMS; no hay tabla local de docentes
  alumno_lms_ref text not null,
  creado_en timestamptz not null default now(),
  primary key (docente_id, alumno_lms_ref)
);

create table if not exists solicitudes (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('justificacion','mensaje','feedback')),
  estado text not null default 'pendiente' check (estado in ('pendiente','aprobada','rechazada','enviada')),
  visibilidad text check (visibilidad in ('solo_hijo','hijo_y_docentes')),
  apoderado_id uuid not null references apoderados(id),
  alumno_lms_ref text not null,
  carga jsonb not null default '{}'::jsonb,
  creada_por text not null default 'apoderado' check (creada_por in ('apoderado','agente')),
  decidida_por text,
  decidida_en timestamptz,
  creada_en timestamptz not null default now(),
  actualizada_en timestamptz not null default now(),
  -- la visibilidad existe solo en mensaje y feedback
  constraint solicitudes_visibilidad_ck check ((tipo = 'justificacion') = (visibilidad is null)),
  -- justificación: la decide secretaría; mensaje/feedback: la decide el padre al enviarla
  constraint solicitudes_estado_ck check (
    (tipo = 'justificacion' and estado in ('pendiente','aprobada','rechazada')) or
    (tipo in ('mensaje','feedback') and estado in ('pendiente','enviada')))
);
create index if not exists solicitudes_apoderado_idx on solicitudes(apoderado_id);
create index if not exists solicitudes_alumno_idx on solicitudes(alumno_lms_ref);

-- D19/D38: la visibilidad por defecto es la más segura, solo el hijo.
create or replace function solicitudes_visibilidad_defecto() returns trigger language plpgsql
as $$ begin
  if new.tipo in ('mensaje','feedback') and new.visibilidad is null then new.visibilidad := 'solo_hijo'; end if;
  return new;
end $$;
drop trigger if exists solicitudes_visibilidad_defecto on solicitudes;
create trigger solicitudes_visibilidad_defecto before insert on solicitudes
  for each row execute function solicitudes_visibilidad_defecto();
drop trigger if exists solicitudes_actualizada on solicitudes;
create trigger solicitudes_actualizada before update on solicitudes
  for each row execute function tocar_actualizada_en();

create table if not exists conversaciones (
  id uuid primary key default gen_random_uuid(),
  apoderado_id uuid not null references apoderados(id),
  titulo text,
  creada_en timestamptz not null default now()
);
create index if not exists conversaciones_apoderado_idx on conversaciones(apoderado_id);

create table if not exists mensajes_chat (
  id bigint generated always as identity primary key,
  conversacion_id uuid not null references conversaciones(id) on delete cascade,
  rol_chat text not null check (rol_chat in ('usuario','agente','sistema')),
  contenido text not null,
  trace_id uuid,                                -- enlaza con decision_log
  creado_en timestamptz not null default now()
);
create index if not exists mensajes_chat_conv_idx on mensajes_chat(conversacion_id, id);

-- D38: RLS activa y FORCE para que ni el dueño de la tabla se salte la política.
do $$ declare t text; begin
  foreach t in array array['apoderados','apoderado_alumno','docente_alumno','solicitudes','conversaciones','mensajes_chat'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
  end loop;
end $$;

-- ===== Permisos (CLS) =====
revoke all on apoderados, apoderado_alumno, docente_alumno, solicitudes, conversaciones, mensajes_chat from step_app, step_ingesta, step_audit, public;

-- D38: CLS; step_audit lee apoderados pero nunca el email (columnas explícitas, sin SELECT de tabla).
grant select on apoderados to step_app;
grant select (id, nombre, lms_apoderado_ref, creado_en) on apoderados to step_audit;
grant insert (id, email, nombre, lms_apoderado_ref) on apoderados to step_app;
grant update (nombre) on apoderados to step_app;
grant select on apoderado_alumno, docente_alumno to step_app;
-- D38: step_app no puede cambiar tipo, dueño ni alumno de una solicitud; solo estado, visibilidad, carga y huella de decisión.
grant select on solicitudes to step_app;
grant insert (id, tipo, estado, visibilidad, apoderado_id, alumno_lms_ref, carga, creada_por) on solicitudes to step_app;
grant update (estado, visibilidad, carga, decidida_por, decidida_en) on solicitudes to step_app;
grant select on conversaciones, mensajes_chat to step_app;
grant insert (id, apoderado_id, titulo) on conversaciones to step_app;
grant update (titulo) on conversaciones to step_app;
grant insert (conversacion_id, rol_chat, contenido, trace_id) on mensajes_chat to step_app;

-- ===== Políticas (todas TO step_app: el resto de roles no tiene política y por tanto no ve filas) =====
drop policy if exists apoderados_sel on apoderados;
create policy apoderados_sel on apoderados for select to step_app
  using (app_rol() = 'secretaria' or (app_rol() = 'apoderado' and id = app_apoderado_id()));
drop policy if exists apoderados_ins on apoderados;
create policy apoderados_ins on apoderados for insert to step_app
  with check (app_rol() = 'apoderado' and id = app_apoderado_id());
drop policy if exists apoderados_upd on apoderados;
create policy apoderados_upd on apoderados for update to step_app
  using (app_rol() = 'apoderado' and id = app_apoderado_id())
  with check (app_rol() = 'apoderado' and id = app_apoderado_id());
-- D38: auditoría ve filas (el email queda vetado por CLS, no por fila).
drop policy if exists apoderados_audit on apoderados;
create policy apoderados_audit on apoderados for select to step_audit using (true);

drop policy if exists apoderado_alumno_sel on apoderado_alumno;
create policy apoderado_alumno_sel on apoderado_alumno for select to step_app
  using (app_rol() = 'secretaria' or (app_rol() = 'apoderado' and apoderado_id = app_apoderado_id()));

drop policy if exists docente_alumno_sel on docente_alumno;
create policy docente_alumno_sel on docente_alumno for select to step_app
  using (app_rol() = 'docente' and docente_id = app_docente_id());

-- Regla 1: el apoderado ve y crea solo lo suyo, y solo de sus hijos.
drop policy if exists solicitudes_apoderado_sel on solicitudes;
create policy solicitudes_apoderado_sel on solicitudes for select to step_app
  using (app_rol() = 'apoderado' and apoderado_id = app_apoderado_id());
drop policy if exists solicitudes_apoderado_ins on solicitudes;
create policy solicitudes_apoderado_ins on solicitudes for insert to step_app
  with check (
    app_rol() = 'apoderado' and apoderado_id = app_apoderado_id()
    and exists (select 1 from apoderado_alumno aa where aa.apoderado_id = app_apoderado_id() and aa.alumno_lms_ref = solicitudes.alumno_lms_ref)
    -- Regla 2: una justificación nace pendiente; el padre no se la aprueba solo
    and (tipo <> 'justificacion' or estado = 'pendiente'));
-- Regla 3: los mensajes y feedback los decide el padre (elige estado y visibilidad); las justificaciones no.
drop policy if exists solicitudes_apoderado_upd on solicitudes;
create policy solicitudes_apoderado_upd on solicitudes for update to step_app
  using (app_rol() = 'apoderado' and apoderado_id = app_apoderado_id() and tipo <> 'justificacion')
  with check (app_rol() = 'apoderado' and apoderado_id = app_apoderado_id() and tipo <> 'justificacion');
-- Regla 2: secretaría ve y decide solo justificaciones.
drop policy if exists solicitudes_secretaria_sel on solicitudes;
create policy solicitudes_secretaria_sel on solicitudes for select to step_app
  using (app_rol() = 'secretaria' and tipo = 'justificacion');
drop policy if exists solicitudes_secretaria_upd on solicitudes;
create policy solicitudes_secretaria_upd on solicitudes for update to step_app
  using (app_rol() = 'secretaria' and tipo = 'justificacion')
  with check (app_rol() = 'secretaria' and tipo = 'justificacion' and estado in ('aprobada','rechazada'));
-- Regla 3: el docente solo ve lo enviado con visibilidad hijo_y_docentes y de alumnos que tiene asignados.
drop policy if exists solicitudes_docente_sel on solicitudes;
create policy solicitudes_docente_sel on solicitudes for select to step_app
  using (
    app_rol() = 'docente'
    and tipo in ('mensaje','feedback') and visibilidad = 'hijo_y_docentes' and estado = 'enviada'
    and exists (select 1 from docente_alumno da where da.docente_id = app_docente_id() and da.alumno_lms_ref = solicitudes.alumno_lms_ref));

drop policy if exists conversaciones_apoderado on conversaciones;
create policy conversaciones_apoderado on conversaciones for all to step_app
  using (app_rol() = 'apoderado' and apoderado_id = app_apoderado_id())
  with check (app_rol() = 'apoderado' and apoderado_id = app_apoderado_id());
-- el chat hereda el aislamiento de su conversación (la subconsulta también pasa por RLS)
drop policy if exists mensajes_chat_apoderado on mensajes_chat;
create policy mensajes_chat_apoderado on mensajes_chat for all to step_app
  using (app_rol() = 'apoderado' and exists (select 1 from conversaciones c where c.id = mensajes_chat.conversacion_id))
  with check (app_rol() = 'apoderado' and exists (select 1 from conversaciones c where c.id = mensajes_chat.conversacion_id));
