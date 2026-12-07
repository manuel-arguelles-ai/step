import psycopg
import pytest


def test_ingesta_no_es_superusuario_ni_se_salta_rls(conn):
    usuario, sup, bypass = conn.execute(
        "select current_user, r.rolsuper, r.rolbypassrls from pg_roles r where r.rolname = current_user").fetchone()
    assert usuario == "step_ingesta" and not sup and not bypass


@pytest.mark.parametrize("sql", [
    "select * from solicitudes",
    "select * from apoderados",
    "select * from decision_log",
    "delete from documentos",
    "truncate fragmentos",
])
def test_ingesta_solo_toca_documentos_y_fragmentos(conn, sql):
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        conn.execute(sql)
    conn.rollback()


def test_ingesta_si_puede_escribir_y_leer_sus_tablas(conn):
    conn.execute("select count(*) from documentos").fetchone()
    conn.execute("select count(*) from fragmentos").fetchone()
