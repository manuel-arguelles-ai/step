-- 005: endurecimiento tras la inspección QA (H3 a H7). Solo añade: no toca 001-004, que ya están aplicadas con datos.

-- ===== H3 + H4 · máquina de estados de solicitudes (D31, D33, D19) =====
-- D19: toda escritura es una solicitud con estado, y el estado solo avanza. Con las políticas solas, quien decidía podía
-- deshacer su decisión, reabrir lo ya enviado o reescribir la carga después. Las políticas ven filas, no transiciones:
-- la transición la vigila este trigger, que mira OLD y NEW.
-- D38: además recorto el permiso por columnas; decidida_por y decidida_en ya no los escribe el cliente, los fijo aquí
-- desde el rol del contexto. Antes cualquiera de los dos roles podía firmar una decisión a nombre de otro.
revoke update (decidida_por, decidida_en) on solicitudes from step_app;

create or replace function solicitudes_maquina_estados() returns trigger language plpgsql
as $$
begin
  if app_rol() = 'secretaria' then
    -- D31: secretaría decide una vez. Una justificación decidida no se re-decide ni vuelve a pendiente.
    if old.tipo <> 'justificacion' or old.estado <> 'pendiente' or new.estado not in ('aprobada','rechazada') then
      raise exception 'secretaría solo decide una justificación pendiente como aprobada o rechazada (estado actual: %)', old.estado
        using errcode = 'check_violation';
    end if;
    -- D31: decidir no es editar. Lo que el padre pidió es lo que se aprueba, no una versión reescrita.
    if new.carga is distinct from old.carga then
      raise exception 'secretaría no edita la carga de una justificación' using errcode = 'check_violation';
    end if;
    -- Descarté guardar el nombre de la persona en decidida_por: hoy el contexto solo trae el rol. Queda el rol, que es
    -- lo único que el servidor sabe con certeza; la identidad individual entra cuando el contexto la traiga (ver README).
    new.decidida_por := 'secretaria';
    new.decidida_en := now();
  elsif app_rol() = 'apoderado' then
    -- D33: el padre decide el envío; una vez enviado el mensaje es un hecho, no un borrador. Lo único que sigue en
    -- sus manos es la visibilidad (retirarle el acceso a los docentes tiene que ser posible, ver prueba 04).
    if old.estado = 'enviada' then
      if new.estado <> 'enviada' or new.carga is distinct from old.carga then
        raise exception 'un mensaje ya enviado no se reabre ni se edita' using errcode = 'check_violation';
      end if;
    elsif new.estado = 'enviada' then
      new.decidida_por := 'apoderado';
      new.decidida_en := now();
    end if;
  end if;
  -- Sin contexto de apoderado o secretaría no llegan filas a este punto desde step_app (RLS). El superusuario y el
  -- dueño de migraciones pasan sin restricción: son mantenimiento, no la aplicación.
  return new;
end $$;
drop trigger if exists solicitudes_maquina_estados on solicitudes;
create trigger solicitudes_maquina_estados before update on solicitudes
  for each row execute function solicitudes_maquina_estados();

-- ===== H6 · decision_log: la sesión sale del contexto (D28) =====
-- D28: el registro tiene que poder reconstruir quién decidió. Con solo el CHECK de dominio, step_app podía escribir
-- sesion_tipo = 'google' en una sesión de prueba. Lo valido contra app.sesion_tipo, que fija la capa de autenticación.
-- Límite que dejo escrito: el dueño (o un superusuario) puede apagar este trigger con ALTER TABLE ... DISABLE TRIGGER.
-- No pongo un event trigger: quien es dueño también podría quitarlo, y la defensa real es que la aplicación no lo es.
-- `actor` sigue siendo texto libre de la aplicación: el contexto no trae una identidad de actor que contrastar.
create or replace function decision_log_valida_sesion() returns trigger language plpgsql
as $$
begin
  if new.sesion_tipo is distinct from app_sesion_tipo() then
    raise exception 'sesion_tipo "%" no coincide con la sesión del contexto "%"', new.sesion_tipo, coalesce(app_sesion_tipo(), 'sin contexto')
      using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists decision_log_valida_sesion on decision_log;
create trigger decision_log_valida_sesion before insert on decision_log
  for each row execute function decision_log_valida_sesion();

-- ===== H7 · step_ingesta con el UPDATE mínimo (D38) =====
-- D38: la ingesta escribe solo documentos y fragmentos, y de ahí solo lo que necesita. Cerrar la versión vieja de una
-- política es actualizar vigente_hasta (services/ingesta, _ajustar_vigencias). Reescribir título, versión, hash o un
-- fragmento ya indexado no es parte de su trabajo: una versión nueva es otra fila con otro sha256.
revoke update on documentos, fragmentos from step_ingesta;
grant update (vigente_hasta) on documentos to step_ingesta;
