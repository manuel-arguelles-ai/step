import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

// Creo una vez la base vacía con el esquema; cada archivo de prueba trabaja sobre su copia.
export default function setup() {
  const dir = resolve(__dirname, '../.test');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  try {
    execFileSync('npx', ['prisma', 'db', 'push', '--skip-generate', '--accept-data-loss'], {
      cwd: resolve(__dirname, '..'),
      env: { ...process.env, DATABASE_URL: `file:${resolve(dir, 'empty.db')}` },
      stdio: 'pipe',
    });
  } catch (e) {
    console.error('global-setup: no se pudo crear la base vacía (se verá como fallo en las pruebas que la usen)');
  }
}
