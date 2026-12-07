// H5: bloqueo simple de archivo para que dos corridas simultáneas no dupliquen avisos. Descartado: un servicio de locks o una tabla;
// para un script manual o de cron en una sola máquina basta crear el archivo en exclusiva (`wx`) con el pid dentro.
import { openSync, closeSync, readFileSync, unlinkSync, writeSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export interface Bloqueo { liberar(): void }

function vivo(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; }
}

export function adquirirBloqueo(archivo: string): Bloqueo {
  mkdirSync(dirname(archivo), { recursive: true });
  for (let intento = 0; intento < 2; intento++) {
    try {
      const fd = openSync(archivo, 'wx');
      writeSync(fd, String(process.pid));
      closeSync(fd);
      return { liberar: () => { try { unlinkSync(archivo); } catch { /* ya no estaba */ } } };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      let pid = NaN;
      try { pid = Number(readFileSync(archivo, 'utf8').trim()); } catch { /* lo borraron entre medias: reintento */ }
      if (vivo(pid)) throw new Error(`otra corrida está en curso (pid ${pid}); si no es así, borra ${archivo}`);
      try { unlinkSync(archivo); } catch { /* otro proceso lo tomó primero: el reintento lo dirá */ }
    }
  }
  throw new Error('otra corrida está en curso (no pude tomar el bloqueo)');
}
