// Provisión de apoderados y vínculos apoderado-alumno en step desde el LMS (R9).
import type pg from 'pg';
import { ErrorLms, type ApoderadoLms, type ClienteLms } from '@/modules/lms';
import { apoderadoIdDesdeLms } from './identidad';

export interface ResultadoProvision { apoderados: number; vinculos: number; vinculosRetirados: number; noEncontrados: string[] }

/**
 * D38: step_app no puede crear vínculos (no tiene INSERT en apoderado_alumno) y step_owner está bajo FORCE RLS sin políticas propias, así
 * que la provisión corre con el usuario administrativo del clúster, como un proceso aparte y nunca desde la aplicación.
 * Idempotente: upsert de apoderados, alta de vínculos que faltan y baja de los que el LMS ya no tiene. No imprime correos.
 * `cuentas` es el mapeo local (correos reales, no versionado); para los slugs sin cuenta pruebo los correos ficticios de la semilla.
 */
export async function provisionarApoderados(op: {
  lms: ClienteLms; admin: pg.Client; cuentas: { guardianSlug: string; email: string }[]; slugs?: string[];
}): Promise<ResultadoProvision> {
  const slugs = [...new Set([...op.cuentas.map((c) => c.guardianSlug), ...(op.slugs ?? [])])].sort();
  const res: ResultadoProvision = { apoderados: 0, vinculos: 0, vinculosRetirados: 0, noEncontrados: [] };
  for (const slug of slugs) {
    const g = await buscarApoderado(op.lms, slug, op.cuentas.find((c) => c.guardianSlug === slug)?.email);
    if (!g) { res.noEncontrados.push(slug); continue; }
    const id = apoderadoIdDesdeLms(g.id);
    const hijos = await op.lms.hijosDeApoderado(g.id);
    const nombre = `${g.givenName} ${g.familyName1}`;
    await op.admin.query('begin');
    try {
      await op.admin.query(
        `insert into apoderados (id, email, nombre, lms_apoderado_ref) values ($1, $2, $3, $4)
         on conflict (id) do update set email = excluded.email, nombre = excluded.nombre, lms_apoderado_ref = excluded.lms_apoderado_ref`,
        [id, g.email.toLowerCase(), nombre, g.id]);
      for (const h of hijos) {
        const r = await op.admin.query(
          `insert into apoderado_alumno (apoderado_id, alumno_lms_ref, parentesco) values ($1, $2, $3)
           on conflict (apoderado_id, alumno_lms_ref) do nothing`, [id, h.id, g.relationship]);
        res.vinculos += r.rowCount ?? 0;
      }
      const baja = await op.admin.query(
        'delete from apoderado_alumno where apoderado_id = $1 and not (alumno_lms_ref = any($2::text[]))', [id, hijos.map((h) => h.id)]);
      res.vinculosRetirados += baja.rowCount ?? 0;
      await op.admin.query('commit');
    } catch (e) { await op.admin.query('rollback'); throw e; }
    res.apoderados++;
  }
  return res;
}

async function buscarApoderado(lms: ClienteLms, slug: string, correo?: string): Promise<ApoderadoLms | null> {
  const nn = slug.split('-')[1] ?? '';
  const candidatos = [correo, `padre${nn}@step.test`, `madre${nn}@step.test`].filter(Boolean) as string[];
  for (const c of candidatos) {
    try {
      const g = await lms.apoderadoPorEmail(c);
      if (g.slug === slug) return g;
    } catch (e) {
      if (!(e instanceof ErrorLms && (e.status === 404 || e.status === 400))) throw e;
    }
  }
  return null;
}
