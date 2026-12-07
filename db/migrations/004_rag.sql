-- 004: tablas del RAG y búsqueda híbrida (D04, D23).
create table if not exists documentos (
  id uuid primary key default gen_random_uuid(),
  sha256 text not null unique check (sha256 ~ '^[0-9a-f]{64}$'),   -- único para no reprocesar el mismo archivo
  titulo text not null,
  version text not null,
  vigente_desde date not null,
  vigente_hasta date,                                              -- NULL = sin vencimiento
  origen text not null,
  creado_en timestamptz not null default now(),
  check (vigente_hasta is null or vigente_hasta >= vigente_desde)
);

create table if not exists fragmentos (
  id bigint generated always as identity primary key,
  documento_id uuid not null references documentos(id) on delete cascade,
  orden integer not null,
  texto text not null,
  embedding vector(1024) not null,                                 -- bge-m3
  embedding_modelo text not null,
  embedding_dim integer not null check (embedding_dim = 1024),
  -- D04: texto completo en español, generado, para fusionarlo con la búsqueda vectorial
  texto_tsv tsvector generated always as (to_tsvector('spanish', texto)) stored,
  unique (documento_id, orden)
);
-- D04: HNSW por distancia coseno (bge-m3 se compara por coseno); GIN para el texto completo.
create index if not exists fragmentos_embedding_hnsw on fragmentos using hnsw (embedding vector_cosine_ops);
create index if not exists fragmentos_texto_gin on fragmentos using gin (texto_tsv);

revoke all on documentos, fragmentos from public, step_app, step_ingesta, step_audit;
-- D38: ingesta inserta y actualiza (sin borrar); la aplicación solo lee. Estas tablas no tienen datos personales, por eso sin RLS.
grant select, insert, update on documentos, fragmentos to step_ingesta;
grant select on documentos, fragmentos to step_app;

-- D23: busco por vector y por texto, fusiono con RRF (k=60) y devuelvo lo necesario para citar: documento, versión y vigencia.
-- Cualquiera de los dos insumos puede faltar (embedding NULL o consulta vacía) y la otra rama sigue funcionando.
create or replace function buscar_hibrido(consulta text, embedding vector(1024), k int default 5)
returns table (
  fragmento_id bigint, documento_id uuid, titulo text, version text,
  vigente_desde date, vigente_hasta date, origen text, texto text,
  score double precision, rango_vector int, rango_texto int)
language sql stable
as $$
  with vigentes as (
    -- la vigencia se filtra antes de buscar: un fragmento vencido o futuro nunca compite
    select f.id, f.embedding, f.texto_tsv
    from fragmentos f join documentos d on d.id = f.documento_id
    where d.vigente_desde <= (now() at time zone 'America/Lima')::date
      and (d.vigente_hasta is null or d.vigente_hasta >= (now() at time zone 'America/Lima')::date)
  ),
  porvector as (
    select v.id, (row_number() over (order by v.embedding <=> buscar_hibrido.embedding))::int as r
    from vigentes v
    where buscar_hibrido.embedding is not null
    order by v.embedding <=> buscar_hibrido.embedding
    limit greatest(buscar_hibrido.k, 1) * 4
  ),
  portexto as (
    select v.id, (row_number() over (order by ts_rank_cd(v.texto_tsv, q.q) desc, v.id))::int as r
    from vigentes v, websearch_to_tsquery('spanish', coalesce(buscar_hibrido.consulta, '')) as q(q)
    where v.texto_tsv @@ q.q
    order by ts_rank_cd(v.texto_tsv, q.q) desc, v.id
    limit greatest(buscar_hibrido.k, 1) * 4
  ),
  fusion as (
    select coalesce(a.id, b.id) as id, a.r as rv, b.r as rt,
           coalesce(1.0 / (60 + a.r), 0) + coalesce(1.0 / (60 + b.r), 0) as s
    from porvector a full join portexto b on a.id = b.id
  )
  select f.id, d.id, d.titulo, d.version, d.vigente_desde, d.vigente_hasta, d.origen, f.texto,
         fu.s::double precision, fu.rv, fu.rt
  from fusion fu
  join fragmentos f on f.id = fu.id
  join documentos d on d.id = f.documento_id
  order by fu.s desc, f.id
  limit greatest(buscar_hibrido.k, 1)
$$;
revoke all on function buscar_hibrido(text, vector, int) from public;
grant execute on function buscar_hibrido(text, vector, int) to step_app, step_ingesta;
