# Evidencia: lms-mock

Salida real de comandos, en orden cronológico. Cada bloque funcional muestra primero el rojo (pruebas escritas antes de implementar)
y luego el verde. Las rutas son relativas a `services/lms-mock/`. Las salidas no se editaron salvo el prefijo absoluto de la máquina, sustituido por `<raíz>`.

### Bloque 001 · ROJO · pruebas de semilla sin implementación

Fecha: 2026-11-27 02:30:33

```
$ npx vitest run

 RUN  v3.2.7 <raíz>/services/lms-mock

global-setup: no se pudo crear la base vacía (se verá como fallo en las pruebas que la usen)

⎯⎯⎯⎯⎯⎯ Failed Suites 2 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  test/dataset.spec.ts [ test/dataset.spec.ts ]
Error: Cannot find module '../prisma/dataset' imported from '<raíz>/services/lms-mock/test/dataset.spec.ts'
 ❯ test/dataset.spec.ts:2:1
      1| import { describe, it, expect } from 'vitest';
      2| import { buildDataset } from '../prisma/dataset';
       | ^
      3| import nombres from '../prisma/seed-data/nombres.json';
      4| 

Caused by: Error: Failed to load url ../prisma/dataset (resolved id: ../prisma/dataset) in <raíz>/services/lms-mock/test/dataset.spec.ts. Does the file exist?
 ❯ loadAndTransform node_modules/vite/dist/node/chunks/config.js:22907:33

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/2]⎯

 FAIL  test/seed.spec.ts [ test/seed.spec.ts ]
Error: Cannot find module '../prisma/seed' imported from '<raíz>/services/lms-mock/test/seed.spec.ts'
 ❯ test/seed.spec.ts:3:1
      1| import { describe, it, expect, afterAll } from 'vitest';
      2| import { newPrisma } from './helpers';
      3| import { seed, digestDb, loadCuentas } from '../prisma/seed';
       | ^
      4| import { writeFileSync } from 'node:fs';
      5| import { resolve } from 'node:path';

Caused by: Error: Failed to load url ../prisma/seed (resolved id: ../prisma/seed) in <raíz>/services/lms-mock/test/seed.spec.ts. Does the file exist?
 ❯ loadAndTransform node_modules/vite/dist/node/chunks/config.js:22907:33

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/2]⎯


 Test Files  2 failed (2)
      Tests  no tests
   Start at  02:30:32
   Duration  688ms (transform 24ms, setup 0ms, collect 0ms, tests 0ms, environment 0ms, prepare 61ms)
```

### Bloque 001 · VERDE (primer intento)

Fecha: 2026-11-27 02:32:07

```
$ npx vitest run

 RUN  v3.2.7 <raíz>/services/lms-mock

 ✓ test/dataset.spec.ts (21 tests) 83ms
 ✓ test/seed.spec.ts (5 tests) 733ms
   ✓ R9 siembra en SQLite > sembrar dos veces en la misma base es idempotente (vacía y vuelve a escribir)  304ms

 Test Files  2 passed (2)
      Tests  26 passed (26)
   Start at  02:32:03
   Duration  3.12s (transform 40ms, setup 0ms, collect 1.50s, tests 815ms, environment 0ms, prepare 67ms)
```

### Bloque 001 · semilla CLI, corrida 1 (base A)

Fecha: 2026-11-27 02:32:14

```
$ env DATABASE_URL=file:$TMP/seed-a.db npm run seed

> lms-mock@0.1.0 seed
> tsc -p tsconfig.json && node dist/services/lms-mock/prisma/seed-cli.js

node:internal/modules/cjs/loader:1607
  throw err;
  ^

Error: Cannot find module 'zod'
Require stack:
- <raíz>/services/lms-mock/dist/contracts/lms.js
- <raíz>/services/lms-mock/dist/services/lms-mock/prisma/seed.js
- <raíz>/services/lms-mock/dist/services/lms-mock/prisma/seed-cli.js
    at Module._resolveFilename (node:internal/modules/cjs/loader:1603:15)
    at wrapResolveFilename (node:internal/modules/cjs/loader:1145:27)
    at defaultResolveImplForCJSLoading (node:internal/modules/cjs/loader:1169:10)
    at resolveForCJSWithHooks (node:internal/modules/cjs/loader:1196:12)
    at Module._load (node:internal/modules/cjs/loader:1370:5)
    at wrapModuleLoad (node:internal/modules/cjs/loader:261:19)
    at Module.require (node:internal/modules/cjs/loader:1713:12)
    at require (node:internal/modules/helpers:318:16)
    at Object.<anonymous> (<raíz>/services/lms-mock/dist/contracts/lms.js:6:15)
    at Module._compile (node:internal/modules/cjs/loader:1968:14) {
  code: 'MODULE_NOT_FOUND',
  requireStack: [
    '<raíz>/services/lms-mock/dist/contracts/lms.js',
    '<raíz>/services/lms-mock/dist/services/lms-mock/prisma/seed.js',
    '<raíz>/services/lms-mock/dist/services/lms-mock/prisma/seed-cli.js'
  ]
}

Node.js v26.12.1
```

### Bloque 001 · semilla CLI, corrida 2 (base B distinta)

Fecha: 2026-11-27 02:32:14

```
$ env DATABASE_URL=file:$TMP/seed-b.db npm run seed

> lms-mock@0.1.0 seed
> tsc -p tsconfig.json && node dist/services/lms-mock/prisma/seed-cli.js

node:internal/modules/cjs/loader:1607
  throw err;
  ^

Error: Cannot find module 'zod'
Require stack:
- <raíz>/services/lms-mock/dist/contracts/lms.js
- <raíz>/services/lms-mock/dist/services/lms-mock/prisma/seed.js
- <raíz>/services/lms-mock/dist/services/lms-mock/prisma/seed-cli.js
    at Module._resolveFilename (node:internal/modules/cjs/loader:1603:15)
    at wrapResolveFilename (node:internal/modules/cjs/loader:1145:27)
    at defaultResolveImplForCJSLoading (node:internal/modules/cjs/loader:1169:10)
    at resolveForCJSWithHooks (node:internal/modules/cjs/loader:1196:12)
    at Module._load (node:internal/modules/cjs/loader:1370:5)
    at wrapModuleLoad (node:internal/modules/cjs/loader:261:19)
    at Module.require (node:internal/modules/cjs/loader:1713:12)
    at require (node:internal/modules/helpers:318:16)
    at Object.<anonymous> (<raíz>/services/lms-mock/dist/contracts/lms.js:6:15)
    at Module._compile (node:internal/modules/cjs/loader:1968:14) {
  code: 'MODULE_NOT_FOUND',
  requireStack: [
    '<raíz>/services/lms-mock/dist/contracts/lms.js',
    '<raíz>/services/lms-mock/dist/services/lms-mock/prisma/seed.js',
    '<raíz>/services/lms-mock/dist/services/lms-mock/prisma/seed-cli.js'
  ]
}

Node.js v26.12.1
```

### Bloque 001 · semilla CLI, corrida 3 (sobre base A ya sembrada)

Fecha: 2026-11-27 02:32:15

```
$ env DATABASE_URL=file:$TMP/seed-a.db npm run seed

> lms-mock@0.1.0 seed
> tsc -p tsconfig.json && node dist/services/lms-mock/prisma/seed-cli.js

node:internal/modules/cjs/loader:1607
  throw err;
  ^

Error: Cannot find module 'zod'
Require stack:
- <raíz>/services/lms-mock/dist/contracts/lms.js
- <raíz>/services/lms-mock/dist/services/lms-mock/prisma/seed.js
- <raíz>/services/lms-mock/dist/services/lms-mock/prisma/seed-cli.js
    at Module._resolveFilename (node:internal/modules/cjs/loader:1603:15)
    at wrapResolveFilename (node:internal/modules/cjs/loader:1145:27)
    at defaultResolveImplForCJSLoading (node:internal/modules/cjs/loader:1169:10)
    at resolveForCJSWithHooks (node:internal/modules/cjs/loader:1196:12)
    at Module._load (node:internal/modules/cjs/loader:1370:5)
    at wrapModuleLoad (node:internal/modules/cjs/loader:261:19)
    at Module.require (node:internal/modules/cjs/loader:1713:12)
    at require (node:internal/modules/helpers:318:16)
    at Object.<anonymous> (<raíz>/services/lms-mock/dist/contracts/lms.js:6:15)
    at Module._compile (node:internal/modules/cjs/loader:1968:14) {
  code: 'MODULE_NOT_FOUND',
  requireStack: [
    '<raíz>/services/lms-mock/dist/contracts/lms.js',
    '<raíz>/services/lms-mock/dist/services/lms-mock/prisma/seed.js',
    '<raíz>/services/lms-mock/dist/services/lms-mock/prisma/seed-cli.js'
  ]
}

Node.js v26.12.1
```

> Nota: los dos fallos anteriores (`Cannot find module 'zod'`) son reales. El código compilado de `contracts/` en `dist/` no encontraba `zod`;
> lo arreglé declarando `zod` también como dependencia del servicio. Las corridas siguientes son con ese arreglo.

### Bloque 001 · semilla CLI, corrida 1 (base A)

Fecha: 2026-11-27 02:32:24

```
$ env DATABASE_URL=file:$TMP/seed-a.db npm run seed

> lms-mock@0.1.0 seed
> tsc -p tsconfig.json && node dist/services/lms-mock/prisma/seed-cli.js

semilla lista · students=40 guardians=34 attendance=7280 results=5120
digest f7a13f4c45dffeafbd498ff9d57d107d415a0d57e6f8cccf615cffc2c221e562
```

### Bloque 001 · semilla CLI, corrida 2 (base B distinta)

Fecha: 2026-11-27 02:32:25

```
$ env DATABASE_URL=file:$TMP/seed-b.db npm run seed

> lms-mock@0.1.0 seed
> tsc -p tsconfig.json && node dist/services/lms-mock/prisma/seed-cli.js

semilla lista · students=40 guardians=34 attendance=7280 results=5120
digest f7a13f4c45dffeafbd498ff9d57d107d415a0d57e6f8cccf615cffc2c221e562
```

### Bloque 001 · semilla CLI, corrida 3 (sobre base A ya sembrada)

Fecha: 2026-11-27 02:32:26

```
$ env DATABASE_URL=file:$TMP/seed-a.db npm run seed

> lms-mock@0.1.0 seed
> tsc -p tsconfig.json && node dist/services/lms-mock/prisma/seed-cli.js

semilla lista · students=40 guardians=34 attendance=7280 results=5120
digest f7a13f4c45dffeafbd498ff9d57d107d415a0d57e6f8cccf615cffc2c221e562
```

### Bloque 002 · ROJO

Fecha: 2026-11-27 02:32:58

```
$ npx vitest run test/api-base.spec.ts

 RUN  v3.2.7 <raíz>/services/lms-mock


⎯⎯⎯⎯⎯⎯ Failed Suites 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  test/api-base.spec.ts [ test/api-base.spec.ts ]
Error: Cannot find module '../src/app' imported from '<raíz>/services/lms-mock/test/helpers.ts'
 ❯ test/helpers.ts:20:1
     18| import type { INestApplication } from '@nestjs/common';
     19| import { seed } from '../prisma/seed';
     20| import { createApp } from '../src/app';
       | ^
     21| 
     22| export const KEY = process.env.LMS_SERVICE_KEY as string;

Caused by: Error: Failed to load url ../src/app (resolved id: ../src/app) in <raíz>/services/lms-mock/test/api-base.spec.ts. Does the file exist?
 ❯ loadAndTransform node_modules/vite/dist/node/chunks/config.js:22907:33

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯


 Test Files  1 failed (1)
      Tests  no tests
   Start at  02:32:57
   Duration  1.05s (transform 38ms, setup 0ms, collect 0ms, tests 0ms, environment 0ms, prepare 30ms)
```

### Bloque 002 · VERDE (primer intento)

Fecha: 2026-11-27 02:33:34

```
$ npx vitest run test/api-base.spec.ts

 RUN  v3.2.7 <raíz>/services/lms-mock

 ❯ test/api-base.spec.ts (14 tests | 1 failed) 404ms
   ✓ R1 health > responde 200 sin clave y sin datos 7ms
   ✓ R2 clave de servicio > sin clave: 401 con cuerpo de error del contrato 2ms
   ✓ R2 clave de servicio > clave errónea: 401 1ms
   ✓ R2 clave de servicio > clave correcta: 200 3ms
   ✓ R2 clave de servicio > sin LMS_SERVICE_KEY el servicio no arranca 4ms
   × R2 clave de servicio > 401 también en rutas de escritura y de otros recursos 9ms
     → expected 404 to be 401 // Object.is equality
   ✓ R3 apoderado por correo > lo encuentra, sin distinguir mayúsculas 2ms
   ✓ R3 apoderado por correo > 404 si no existe y 400 si falta el correo 2ms
   ✓ R4 hijos del apoderado > devuelve los dos hijos del apoderado 01 3ms
   ✓ R4 hijos del apoderado > 403 si x-guardian-id es otro; 200 si coincide; 404 si no existe 2ms
   ✓ R5 alumno y cursos > GET /students/:id valida contra el contrato 1ms
   ✓ R5 alumno y cursos > 403 cuando el alumno no es hijo del apoderado de la cabecera (todas las rutas de alumno) 2ms
   ✓ R5 alumno y cursos > cursos con docente, matrícula y sílabo de 8 a 10 temas en orden 2ms
   ✓ R5 alumno y cursos > 404 con forma de error para alumno inexistente 1ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  test/api-base.spec.ts > R2 clave de servicio > 401 también en rutas de escritura y de otros recursos
AssertionError: expected 404 to be 401 // Object.is equality

- Expected
+ Received

- 401
+ 404

 ❯ test/api-base.spec.ts:38:97
     36|   });
     37|   it('401 también en rutas de escritura y de otros recursos', async ()…
     38|     expect((await t.http().post('/v1/students/alu-01/absence-justifica…
       |                                                                                                 ^
     39|     expect((await t.http().patch('/v1/absence-justifications/x').send(…
     40|     expect((await t.http().get('/v1/students/alu-01/messages')).status…

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯


 Test Files  1 failed (1)
      Tests  1 failed | 13 passed (14)
   Start at  02:33:32
   Duration  1.62s (transform 51ms, setup 0ms, collect 305ms, tests 404ms, environment 0ms, prepare 42ms)
```

### Bloque 002 · VERDE (tras mover la clave a middleware)

Fecha: 2026-11-27 02:33:50

```
$ npx vitest run test/api-base.spec.ts

 RUN  v3.2.7 <raíz>/services/lms-mock

 ✓ test/api-base.spec.ts (14 tests) 363ms

 Test Files  1 passed (1)
      Tests  14 passed (14)
   Start at  02:33:48
   Duration  1.58s (transform 45ms, setup 0ms, collect 293ms, tests 363ms, environment 0ms, prepare 30ms)
```

### Bloque 003 · ROJO

Fecha: 2026-11-27 02:34:19

```
$ npx vitest run test/attendance-grades.spec.ts

 RUN  v3.2.7 <raíz>/services/lms-mock

 ❯ test/attendance-grades.spec.ts (9 tests | 9 failed) 345ms
   × R1 asistencia > sin rango devuelve todo el año con resumen consistente 10ms
     → expected 404 to be 200 // Object.is equality
   × R1 asistencia > el rango es inclusivo y filtra 1ms
     → Cannot read properties of undefined (reading 'parse')
   × R1 asistencia > un feriado no aparece en los registros 1ms
     → Cannot read properties of undefined (reading 'parse')
   × R2 validación de fechas > 400 si la fecha está mal o el rango es inverso 1ms
     → expected 404 to be 400 // Object.is equality
   × R3-R5 notas y promedios > sin filtros devuelve todas las notas y 24 promedios curso-bimestre 1ms
     → expected 404 to be 200 // Object.is equality
   × R3-R5 notas y promedios > filtra por curso y bimestre y calcula el promedio en el servidor 1ms
     → Cannot read properties of undefined (reading 'parse')
   × R3-R5 notas y promedios > promedios por tema permiten ver fuertes y débiles 0ms
     → Cannot read properties of undefined (reading 'parse')
   × R3-R5 notas y promedios > 400 con bimestre fuera de rango y 404 con curso inexistente 1ms
     → expected 404 to be 400 // Object.is equality
   × R6 aislamiento por x-guardian-id > 403 si el alumno no es hijo del apoderado indicado 1ms
     → expected 404 to be 403 // Object.is equality

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 9 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  test/attendance-grades.spec.ts > R1 asistencia > sin rango devuelve todo el año con resumen consistente
AssertionError: expected 404 to be 200 // Object.is equality

- Expected
+ Received

- 200
+ 404

 ❯ test/attendance-grades.spec.ts:14:22
     12|   it('sin rango devuelve todo el año con resumen consistente', async (…
     13|     const r = await t.get('/v1/students/alu-01/attendance');
     14|     expect(r.status).toBe(200);
       |                      ^
     15|     const b = AttendanceResponse.parse(r.body);
[... 93 líneas omitidas ...]
- Expected
+ Received

- 400
+ 404

 ❯ test/attendance-grades.spec.ts:80:75
     78|   });
     79|   it('400 con bimestre fuera de rango y 404 con curso inexistente', as…
     80|     expect((await t.get('/v1/students/alu-02/grades?bimester=5')).stat…
       |                                                                           ^
     81|     expect((await t.get('/v1/students/alu-02/grades?bimester=0')).stat…
     82|     expect((await t.get('/v1/students/alu-02/grades?courseId=cur-xyz')…

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[8/9]⎯

 FAIL  test/attendance-grades.spec.ts > R6 aislamiento por x-guardian-id > 403 si el alumno no es hijo del apoderado indicado
AssertionError: expected 404 to be 403 // Object.is equality

- Expected
+ Received

- 403
+ 404

 ❯ test/attendance-grades.spec.ts:89:71
     87|   it('403 si el alumno no es hijo del apoderado indicado', async () =>…
     88|     const h = { 'x-guardian-id': 'gua-01' }; // alu-03 es de gua-02
     89|     expect((await t.get('/v1/students/alu-03/attendance', h)).status).…
       |                                                                       ^
     90|     expect((await t.get('/v1/students/alu-03/grades', h)).status).toBe…
     91|     expect((await t.get('/v1/students/alu-03/grades', { 'x-guardian-id…

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[9/9]⎯


 Test Files  1 failed (1)
      Tests  9 failed (9)
   Start at  02:34:17
   Duration  1.52s (transform 41ms, setup 0ms, collect 296ms, tests 345ms, environment 0ms, prepare 29ms)
```

### Bloque 003 · VERDE

Fecha: 2026-11-27 02:34:40

```
$ npx vitest run test/attendance-grades.spec.ts

 RUN  v3.2.7 <raíz>/services/lms-mock

 ✓ test/attendance-grades.spec.ts (9 tests) 365ms

 Test Files  1 passed (1)
      Tests  9 passed (9)
   Start at  02:34:38
   Duration  1.55s (transform 42ms, setup 0ms, collect 295ms, tests 365ms, environment 0ms, prepare 32ms)
```

### Bloque 004 · ROJO

Fecha: 2026-11-27 02:35:32

```
$ npx vitest run test/justifications.spec.ts

 RUN  v3.2.7 <raíz>/services/lms-mock

 ❯ test/justifications.spec.ts (14 tests | 14 failed) 385ms
   × R1-R3 crear la solicitud > nace pendiente, no cambia la asistencia 16ms
     → expected 404 to be 201 // Object.is equality
   × R1-R3 crear la solicitud > no se puede nacer aprobado: el cuerpo es estricto 1ms
     → expected 404 to be 400 // Object.is equality
   × R1-R3 crear la solicitud > 400 con cuerpo inválido 1ms
     → expected 404 to be 400 // Object.is equality
   × R1-R3 crear la solicitud > 422 si ese día no fue falta; 409 si ya hay solicitud pendiente 1ms
     → expected 404 to be 422 // Object.is equality
   × R1-R3 crear la solicitud > 409 si la falta ya está justificada 1ms
     → expected 404 to be 409 // Object.is equality
   × R1-R3 crear la solicitud > la secretaria también puede registrarla; el docente no; sin rol tampoco 1ms
     → expected 404 to be 201 // Object.is equality
   × R1-R3 crear la solicitud > 404 con alumno inexistente y 403 con x-guardian-id ajeno 2ms
     → expected 404 to be 403 // Object.is equality
   × R4 listado > lista las solicitudes del alumno 1ms
     → expected 404 to be 200 // Object.is equality
   × R4 listado > incluye las aprobadas de la semilla 0ms
     → Cannot read properties of undefined (reading 'parse')
   × R5-R6 decisión de secretaría > solo la secretaria decide: apoderado, docente y sin rol reciben 403 y nada cambia 0ms
     → Cannot read properties of undefined (reading 'id')
   × R5-R6 decisión de secretaría > 400 con cuerpo inválido; 404 con id inexistente 0ms
     → Cannot read properties of undefined (reading 'id')
   × R5-R6 decisión de secretaría > aprobar marca la asistencia como falta_justificada 0ms
     → Cannot read properties of undefined (reading 'id')
   × R5-R6 decisión de secretaría > una solicitud resuelta no se decide de nuevo (409) 0ms
     → Cannot read properties of undefined (reading 'id')
   × R5-R6 decisión de secretaría > rechazar deja la falta como está y permite solicitar otra vez 0ms
     → Cannot read properties of undefined (reading 'id')

⎯⎯⎯⎯⎯⎯ Failed Tests 14 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  test/justifications.spec.ts > R1-R3 crear la solicitud > nace pendiente, no cambia la asistencia
AssertionError: expected 404 to be 201 // Object.is equality

- Expected
+ Received
[... 184 líneas omitidas ...]
TypeError: Cannot read properties of undefined (reading 'id')
 ❯ test/justifications.spec.ts:105:67
    103|   });
    104|   it('aprobar marca la asistencia como falta_justificada', async () =>…
    105|     const r = await t.patch(`/v1/absence-justifications/${pend[0].id}`…
       |                                                                   ^
    106|     expect(r.status).toBe(200);
    107|     const j = AbsenceJustification.parse(r.body);

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[12/14]⎯

 FAIL  test/justifications.spec.ts > R5-R6 decisión de secretaría > una solicitud resuelta no se decide de nuevo (409)
TypeError: Cannot read properties of undefined (reading 'id')
 ❯ test/justifications.spec.ts:114:65
    112|   });
    113|   it('una solicitud resuelta no se decide de nuevo (409)', async () =>…
    114|     expect((await t.patch(`/v1/absence-justifications/${pend[0].id}`, …
       |                                                                 ^
    115|   });
    116|   it('rechazar deja la falta como está y permite solicitar otra vez', …

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[13/14]⎯

 FAIL  test/justifications.spec.ts > R5-R6 decisión de secretaría > rechazar deja la falta como está y permite solicitar otra vez
TypeError: Cannot read properties of undefined (reading 'id')
 ❯ test/justifications.spec.ts:117:67
    115|   });
    116|   it('rechazar deja la falta como está y permite solicitar otra vez', …
    117|     const r = await t.patch(`/v1/absence-justifications/${pend[1].id}`…
       |                                                                   ^
    118|     expect(r.status).toBe(200);
    119|     expect(AbsenceJustification.parse(r.body).status).toBe('rechazada'…

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[14/14]⎯


 Test Files  1 failed (1)
      Tests  14 failed (14)
   Start at  02:35:30
   Duration  1.58s (transform 54ms, setup 0ms, collect 302ms, tests 385ms, environment 0ms, prepare 39ms)
```

### Bloque 004 · VERDE

Fecha: 2026-11-27 02:35:49

```
$ npx vitest run test/justifications.spec.ts

 RUN  v3.2.7 <raíz>/services/lms-mock

 ❯ test/justifications.spec.ts (14 tests | 1 failed) 378ms
   ✓ R1-R3 crear la solicitud > nace pendiente, no cambia la asistencia 16ms
   ✓ R1-R3 crear la solicitud > no se puede nacer aprobado: el cuerpo es estricto 3ms
   ✓ R1-R3 crear la solicitud > 400 con cuerpo inválido 2ms
   ✓ R1-R3 crear la solicitud > 422 si ese día no fue falta; 409 si ya hay solicitud pendiente 3ms
   ✓ R1-R3 crear la solicitud > 409 si la falta ya está justificada 1ms
   ✓ R1-R3 crear la solicitud > la secretaria también puede registrarla; el docente no; sin rol tampoco 3ms
   ✓ R1-R3 crear la solicitud > 404 con alumno inexistente y 403 con x-guardian-id ajeno 2ms
   ✓ R4 listado > lista las solicitudes del alumno 1ms
   ✓ R4 listado > incluye las aprobadas de la semilla 1ms
   ✓ R5-R6 decisión de secretaría > solo la secretaria decide: apoderado, docente y sin rol reciben 403 y nada cambia 1ms
   × R5-R6 decisión de secretaría > 400 con cuerpo inválido; 404 con id inexistente 4ms
     → expected 400 to be 404 // Object.is equality
   ✓ R5-R6 decisión de secretaría > aprobar marca la asistencia como falta_justificada 2ms
   ✓ R5-R6 decisión de secretaría > una solicitud resuelta no se decide de nuevo (409) 1ms
   ✓ R5-R6 decisión de secretaría > rechazar deja la falta como está y permite solicitar otra vez 2ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  test/justifications.spec.ts > R5-R6 decisión de secretaría > 400 con cuerpo inválido; 404 con id inexistente
AssertionError: expected 400 to be 404 // Object.is equality

- Expected
+ Received

- 404
+ 400

 ❯ test/justifications.spec.ts:102:119
    100|     expect((await t.patch(`/v1/absence-justifications/${pend[0].id}`, …
    101|     expect((await t.patch(`/v1/absence-justifications/${pend[0].id}`, …
    102|     expect((await t.patch('/v1/absence-justifications/jus-9999', { sta…
       |                                                                                                                       ^
    103|   });
    104|   it('aprobar marca la asistencia como falta_justificada', async () =>…

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯


 Test Files  1 failed (1)
      Tests  1 failed | 13 passed (14)
   Start at  02:35:48
   Duration  1.45s (transform 50ms, setup 0ms, collect 311ms, tests 378ms, environment 0ms, prepare 44ms)
```

> Nota: el único fallo del verde anterior fue un error de mi prueba, no del servicio: usé el comentario `'ok'` (2 caracteres) y el contrato exige mínimo 3, por eso devolvió 400 antes de llegar al 404. Corregí el texto de la prueba y repetí.

### Bloque 004 · VERDE (prueba corregida)

Fecha: 2026-11-27 02:35:56

```
$ npx vitest run test/justifications.spec.ts

 RUN  v3.2.7 <raíz>/services/lms-mock

 ✓ test/justifications.spec.ts (14 tests) 242ms

 Test Files  1 passed (1)
      Tests  14 passed (14)
   Start at  02:35:54
   Duration  1.06s (transform 43ms, setup 0ms, collect 148ms, tests 242ms, environment 0ms, prepare 23ms)
```

### Bloque 005 · ROJO

Fecha: 2026-11-27 02:36:17

```
$ npx vitest run test/messages.spec.ts

 RUN  v3.2.7 <raíz>/services/lms-mock

 ❯ test/messages.spec.ts (9 tests | 9 failed) 360ms
   × R1 crear mensaje > visibilidad por defecto solo_hijo, estado enviado y autor = apoderado del alumno 15ms
     → expected 404 to be 201 // Object.is equality
   × R1 crear mensaje > el padre puede elegir hijo_y_docentes 1ms
     → expected 404 to be 201 // Object.is equality
   × R1 crear mensaje > 400 con visibilidad inválida, cuerpo vacío o campos extra 1ms
     → expected 404 to be 400 // Object.is equality
   × R1 crear mensaje > 403 si no es apoderado 1ms
     → expected 404 to be 403 // Object.is equality
   × R2-R4 lectura según rol > el apoderado ve todos, el más reciente primero 0ms
     → Cannot read properties of undefined (reading 'parse')
   × R2-R4 lectura según rol > el docente ve solo hijo_y_docentes 1ms
     → expected 404 to be 200 // Object.is equality
   × R2-R4 lectura según rol > 403 para docente sin x-teacher-id, desconocido o que no enseña al alumno 1ms
     → expected 404 to be 403 // Object.is equality
   × R2-R4 lectura según rol > 403 para secretaria y sin rol 1ms
     → expected 404 to be 403 // Object.is equality
   × R5 aislamiento > 403 con x-guardian-id ajeno y 404 con alumno inexistente 1ms
     → expected 404 to be 403 // Object.is equality

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 9 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  test/messages.spec.ts > R1 crear mensaje > visibilidad por defecto solo_hijo, estado enviado y autor = apoderado del alumno
AssertionError: expected 404 to be 201 // Object.is equality

- Expected
+ Received

- 201
+ 404

 ❯ test/messages.spec.ts:16:22
     14|   it('visibilidad por defecto solo_hijo, estado enviado y autor = apod…
     15|     const r = await t.post(url, { body: 'Estoy orgulloso de tu avance …
     16|     expect(r.status).toBe(201);
       |                      ^
     17|     const m = Message.parse(r.body);
[... 114 líneas omitidas ...]
- Expected
+ Received

- 403
+ 404

 ❯ test/messages.spec.ts:67:67
     65|   });
     66|   it('403 para secretaria y sin rol', async () => {
     67|     expect((await t.get(url, { 'x-role': 'secretaria' })).status).toBe…
       |                                                                   ^
     68|     expect((await t.get(url)).status).toBe(403);
     69|   });

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[8/9]⎯

 FAIL  test/messages.spec.ts > R5 aislamiento > 403 con x-guardian-id ajeno y 404 con alumno inexistente
AssertionError: expected 404 to be 403 // Object.is equality

- Expected
+ Received

- 403
+ 404

 ❯ test/messages.spec.ts:74:78
     72| describe('R5 aislamiento', () => {
     73|   it('403 con x-guardian-id ajeno y 404 con alumno inexistente', async…
     74|     expect((await t.get(url, { ...APO, 'x-guardian-id': 'gua-02' })).s…
       |                                                                              ^
     75|     expect((await t.post(url, { body: 'Hola' }, { ...APO, 'x-guardian-…
     76|     expect((await t.get(url, { ...APO, 'x-guardian-id': 'gua-01' })).s…

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[9/9]⎯


 Test Files  1 failed (1)
      Tests  9 failed (9)
   Start at  02:36:15
   Duration  1.54s (transform 49ms, setup 0ms, collect 308ms, tests 360ms, environment 0ms, prepare 35ms)
```

### Bloque 005 · VERDE

Fecha: 2026-11-27 02:36:31

```
$ npx vitest run test/messages.spec.ts

 RUN  v3.2.7 <raíz>/services/lms-mock

 ✓ test/messages.spec.ts (9 tests) 360ms

 Test Files  1 passed (1)
      Tests  9 passed (9)
   Start at  02:36:30
   Duration  1.37s (transform 48ms, setup 0ms, collect 312ms, tests 360ms, environment 0ms, prepare 28ms)
```

### Suite completa

Fecha: 2026-11-27 02:36:44

```
$ npx vitest run

 RUN  v3.2.7 <raíz>/services/lms-mock

 ✓ test/dataset.spec.ts (21 tests) 124ms
 ✓ test/api-base.spec.ts (14 tests) 668ms
 ✓ test/messages.spec.ts (9 tests) 679ms
 ✓ test/attendance-grades.spec.ts (9 tests) 684ms
 ✓ test/justifications.spec.ts (14 tests) 704ms
 ✓ test/seed.spec.ts (5 tests) 1010ms
   ✓ R9 siembra en SQLite > escribe los conteos esperados  496ms

 Test Files  6 passed (6)
      Tests  72 passed (72)
   Start at  02:36:41
   Duration  2.13s (transform 106ms, setup 0ms, collect 1.91s, tests 3.87s, environment 0ms, prepare 262ms)
```

### Compilación tsc (build)

Fecha: 2026-11-27 02:36:45

```
$ npm run build

> lms-mock@0.1.0 build
> prisma generate && tsc -p tsconfig.json

Prisma schema loaded from prisma/schema.prisma

✔ Generated Prisma Client (v6.19.3) to ./node_modules/@prisma/client in 267ms

Start by importing your Prisma Client (See: https://pris.ly/d/importing-client)

Tip: Want to turn off tips and other hints? https://pris.ly/tip-4-nohints
```

### Servidor real (puerto 3199, base sembrada) · consultas con curl

Fecha: 2026-11-27 02:37:21

```
$ zsh $TMP/curl.sh
$ curl -s -w " [HTTP %{http_code}]" /v1/health
{"status":"ok"} [HTTP 200]
$ curl sin clave /v1/students/alu-01
{"error":{"code":"no_autenticado","message":"Clave de servicio ausente o incorrecta"}} [HTTP 401]
$ curl con clave /v1/guardians?email=madre02@step.test
{"id":"gua-02","givenName":"Claudia","familyName1":"Flores","familyName2":"Cáceres","slug":"apoderado-02","email":"madre02@step.test","relationship":"madre"} [HTTP 200]
$ curl /v1/guardians/gua-02/students
{"students":[{"id":"alu-03","givenName":"Stephanie","familyName1":"Alarcón","familyName2":"Flores","slug":"alumno-03","sex":"F","birthDate":"2010-10-24","section":"A","guardianId":"gua-02"}]} [HTTP 200]
$ curl /v1/students/alu-03/attendance?from=2026-03-02&to=2026-03-06 (resumen)
{"total":5,"presente":4,"tardanza":1,"falta":0,"falta_justificada":0,"inasistencias":0,"porcentajeAsistencia":100} 5 registros
$ curl /v1/students/alu-03/grades?courseId=cur-alge&bimester=1 (promedios)
6 notas [{"lineItemId":"ev-alge-b1-01","courseId":"cur-alge","courseName":"Álgebra","bimester":1,"topicId":"cur-alge-t01","topic":"Leyes de exponentes","kind":"practica","title":"Práctica 1: Leyes de exponentes","date":"2026-03-10","score":12},{"lineItemId":"ev-alge-b1-02","courseId":"cur-alge","courseName":"Álgebra","bimester":1,"topicId":"cur-alge-t02","topic":"Polinomios","kind":"practica","title":"Práctica 2: Polinomios","date":"2026-03-19","score":15}]
[{"average":13.83,"count":6,"courseId":"cur-alge","courseName":"Álgebra","bimester":1}] general 13.83
$ curl x-guardian-id ajeno -> 403
{"error":{"code":"alumno_ajeno","message":"El alumno no es hijo de ese apoderado"}} [HTTP 403]
$ POST justificacion (apoderado) a una falta
{"id":"jus-0d469c64","studentId":"alu-03","date":"2026-05-15","reason":"Cita médica","status":"pendiente","requestedBy":"apoderado","createdAt":"2026-11-27T07:37:21.343Z","decidedAt":null,"decisionComment":null} [HTTP 201]
```

### Docker · construcción y ejecución de la imagen

Fecha: 2026-11-27 02:38:45

```
$ docker build -f services/lms-mock/Dockerfile -t step-lms-mock:borrador .   (exit 0; primer intento falló, ver nota)
docker-build2.log:Successfully built ba8013688f73
docker-build2.log:Successfully tagged step-lms-mock:borrador
lms.ts(3,19): error TS2307: Cannot find module 'zod' or its corresponding type declarations.
imagen step-lms-mock:borrador tamaño 642MB
$ docker exec lms-mock-prueba id
uid=100(lms) gid=101(lms) groups=101(lms)
$ curl /v1/health
{"status":"ok"} [HTTP 200]
$ curl /v1/students/alu-01 con clave
{"id":"alu-01","givenName":"Luciano","familyName1":"Huamaní","familyName2":"Yupanqui","slug":"alumno-01","sex":"M","birthDate":"2011-02-05","section":"A","guardianId":"gua-01"} [HTTP 200]
$ docker run sin LMS_SERVICE_KEY
Falta la variable de entorno LMS_SERVICE_KEY
contenedor detenido
```

> Nota: el primer `docker build` falló con el error `TS2307 Cannot find module 'zod'` (contracts/ no encontraba node_modules dentro de la imagen); lo arreglé con un enlace simbólico en la etapa de compilación y el segundo build terminó bien. La base `node:22-alpine` funcionó con Prisma (instalé `openssl` en Alpine).

### VERDE FINAL · suite completa tras README, comentarios y Dockerfile

Fecha: 2026-11-27 02:39:17

```
$ npx vitest run

 RUN  v3.2.7 <raíz>/services/lms-mock

 ✓ test/dataset.spec.ts (21 tests) 102ms
 ✓ test/api-base.spec.ts (14 tests) 802ms
 ✓ test/messages.spec.ts (9 tests) 810ms
 ✓ test/attendance-grades.spec.ts (9 tests) 809ms
 ✓ test/justifications.spec.ts (14 tests) 832ms
 ✓ test/seed.spec.ts (5 tests) 1198ms
   ✓ R9 siembra en SQLite > escribe los conteos esperados  631ms
   ✓ R9 siembra en SQLite > dos siembras en bases distintas dan el mismo digest  313ms

 Test Files  6 passed (6)
      Tests  72 passed (72)
   Start at  02:39:14
   Duration  2.70s (transform 121ms, setup 0ms, collect 1.99s, tests 4.55s, environment 0ms, prepare 297ms)
```

### tsc sin emitir (tipos)

Fecha: 2026-11-27 02:39:18

```
$ npx tsc -p tsconfig.json --noEmit

```

## Ajuste A · justificaciones en los tres estados (D31, D34)

Antes todas las justificaciones nacían `aprobada` (82). Ahora la semilla trae mayoría aprobada, algunas pendientes y algunas rechazadas. Los pendientes y rechazados usan un generador propio (`SEED ^ 0x31d34`), así que asistencia y notas no cambian (attendance=7280, results=5120).

### ROJO · pruebas nuevas R6b y conteo por estado en la siembra

Fecha: 2026-11-27 02:47:13

```
$ npx vitest run test/dataset.spec.ts test/seed.spec.ts
 ❯ test/dataset.spec.ts (26 tests | 2 failed)
   × R6b justificaciones en los tres estados (D31, D34) > hay aprobadas, pendientes y rechazadas, y la mayoría está aprobada
     → expected 0 to be greater than or equal to 5
   × R6b justificaciones en los tres estados (D31, D34) > apoderado-01 (dos hijos) y apoderado-02 tienen al menos una pendiente y una rechazada
     → expected false to be true // Object.is equality
 ❯ test/seed.spec.ts (5 tests | 1 failed)
   × R9 siembra en SQLite > escribe los conteos esperados
     → expected 0 to be greater than 4
```

(Las otras 3 pruebas de R6b ya pasaban en rojo porque con solo aprobadas se cumplen por vacuidad.)

### Segundo rojo · efecto colateral en una prueba existente

Fecha: 2026-11-27 02:47:28

```
$ npx vitest run
 ❯ test/justifications.spec.ts (14 tests | 1 failed)
   × R4 listado > lista las solicitudes del alumno
     → expected 3 to be 2
 Tests  1 failed | 76 passed (77)
```

La prueba escogía al primer alumno con 5 faltas y contaba sus pendientes; la semilla nueva ya le trae una. La corrijo para que escoja un alumno sin pendientes sembradas y use solo faltas sin ninguna solicitud (primera elección sin faltas libres dio otro rojo: ningún alumno cumplía; con faltas libres sí, alu-04 y alu-39).

### VERDE

Fecha: 2026-11-27 02:47:50

```
$ npx vitest run
 ✓ test/dataset.spec.ts (26 tests)
 ✓ test/messages.spec.ts (9 tests)
 ✓ test/api-base.spec.ts (14 tests)
 ✓ test/attendance-grades.spec.ts (9 tests)
 ✓ test/justifications.spec.ts (14 tests)
 ✓ test/seed.spec.ts (5 tests)
 Test Files  6 passed (6)
      Tests  77 passed (77)
$ npx tsc -p tsconfig.json --noEmit    (sin errores)
```

### Semilla CLI, tres corridas (A, B distinta, A otra vez)

Fecha: 2026-11-27 02:48:09

```
$ env DATABASE_URL=file:$TMP/seed-{a,b,a}.db CUENTAS_PRUEBA_PATH=<inexistente> npm run seed
semilla lista · students=40 guardians=34 attendance=7280 results=5120
digest ac63e1960d4811958d13067c5d2776f0673b19feb888e9fd4d4c7e36a917a7a4   (corrida 1, base A)
digest ac63e1960d4811958d13067c5d2776f0673b19feb888e9fd4d4c7e36a917a7a4   (corrida 2, base B)
digest ac63e1960d4811958d13067c5d2776f0673b19feb888e9fd4d4c7e36a917a7a4   (corrida 3, base A ya sembrada)
```

Digest anterior (solo aprobadas): `f7a13f4c45dffeafbd498ff9d57d107d415a0d57e6f8cccf615cffc2c221e562`. Digest nuevo: `ac63e196...a7a4`.

Justificaciones por estado: aprobada 82, pendiente 15, rechazada 21 (118 en total). apoderado-01: 3 aprobadas, 2 pendientes, 2 rechazadas; apoderado-02: 4 aprobadas, 1 pendiente, 1 rechazada.

Nota: se corrió con `CUENTAS_PRUEBA_PATH` apuntando a un archivo inexistente porque `data/cuentas-prueba.local.json` hoy es un objeto y no la lista `[{ guardianSlug, email }]` que exige `loadCuentas`; sin ese ajuste el CLI falla con ZodError (no lo toqué: es de otro encargo).

## Endurecimiento tras inspección QA (H9 a H12, H14)

Línea base antes de tocar nada: 77 pruebas en verde. Pruebas nuevas en `test/hardening.spec.ts` (14), escritas y ejecutadas antes del arreglo.

### ROJO · `npx vitest run test/hardening.spec.ts`

Fecha: 2026-11-27 02:55:23

```
$ npx vitest run test/hardening.spec.ts
 Test Files  1 failed (1)
      Tests  10 failed | 4 passed (14)
```

Detalle de los fallos (recortado): H10 vacío → 200 en vez de 400/403; apoderado sin cabecera escribe mensaje → 201; cuerpo de 10 MB → 500; `courseId[]=x` → 200; `bimester=0x1` → 200; parámetro desconocido → 200; `2026-02-30` → 200; el 404 incluye el id recibido; `HEAD /v1/health` → 401.
H9 ya pasaba en rojo (la implementación comparaba bien): la prueba es de regresión. Prueba de mutación: sustituyendo `dado.length === esperado.length && timingSafeEqual(...)` por solo la comparación de longitudes, H9 falla con `expected 200 to be 401`; restaurado el código, vuelve a pasar.

### Arreglo y efecto colateral

Con rol `apoderado` y cabecera obligatoria, 11 pruebas viejas (`messages.spec.ts`, `justifications.spec.ts`) fallaron con 400 porque escribían como apoderado sin `x-guardian-id`; se corrigieron para enviarlo (esa omisión era justo el hueco H10).

### VERDE

Fecha: 2026-11-27 02:56:36 (inicio) · 2026-11-27 02:56:39 (fin)

```
$ npx vitest run ; npx tsc --noEmit
 ✓ test/dataset.spec.ts (26 tests) 132ms
 ✓ test/api-base.spec.ts (14 tests) 768ms
 ✓ test/messages.spec.ts (9 tests) 779ms
 ✓ test/attendance-grades.spec.ts (9 tests) 784ms
 ✓ test/justifications.spec.ts (14 tests) 801ms
 ✓ test/hardening.spec.ts (14 tests) 800ms
 ✓ test/seed.spec.ts (5 tests) 1090ms
 Test Files  7 passed (7)
      Tests  91 passed (91)
ok
```

Semilla (con `CUENTAS_PRUEBA_PATH` inexistente): digest `ac63e1960d4811958d13067c5d2776f0673b19feb888e9fd4d4c7e36a917a7a4`, sin cambios. `dist/` borrado.

### H14 · IDs de decisión verificados contra `decisiones.json`
- `service-key.middleware.ts` y `app.ts:23`: D25 (contrato REST) era incorrecto; pasan a D38 (su seguimiento: en SQLite el aislamiento va en la API con una credencial por servicio).
- `guardians.controller.ts:22`: D32 (preguntar de qué hijo) era incorrecto; el 403 por apoderado ajeno es defensa en profundidad y cita D38. También en `access.service.ts`.
- `contracts/lms.ts:1` y `common/zod.ts:4`: D16 se deja. Su seguimiento confirma Zod y la carpeta `contracts/` como fuente única; solo el título (abstracción del proveedor) despista.

## Libreta de un vistazo (spec 015, 2026-11-27 08:55 a 09:00 Lima)
Spec: `specs/015-libreta/`. Pruebas nuevas: `test/libreta-datos.spec.ts` (11) y `test/libreta-api.spec.ts` (9); `dataset.spec.ts` (R7) y `seed.spec.ts` actualizadas.

### Qué cambió en los datos
- **Evaluaciones no rendidas:** si el alumno tiene `falta` o `falta_justificada` el día de una evaluación, esa evaluación queda sin `Result`. Es un filtro
  determinista sobre lo ya generado (sin sorteo nuevo): asistencia, justificaciones y el resto de las notas quedan idénticas. 5120 → 4933 notas (187 no rendidas).
  Como todas las evaluaciones de un mismo número caen el mismo día en los seis cursos, una falta en día de examen deja sin nota a varios cursos a la vez.
- **Conducta por bimestre** (AD, A, B, C de MINEDU) con comentario y tutor (docente de Aritmética en la sección A, de Razonamiento Verbal en la B).
  Puntos en contra = 0,5 por tardanza + 1 por falta sin justificar del bimestre; AD o A (mitad y mitad) con ≤ 1, A con ≤ 2,5, B con ≤ 4, C con más.
  Resultado: AD 27, A 101, B 29, C 3 de 160. El comentario nombra la causa (tardanzas o faltas) en B y C.
- **Comentario del docente** por alumno, curso y bimestre (960): primera frase según el promedio del bimestre (16 aperturas en 4 niveles con 11 y 14 como
  fronteras) más el cambio frente al bimestre anterior («subió/bajó N puntos» solo si es de 1,5 o más); segunda frase según lo que pasó: evaluación no
  rendida (con su tema), tema más flojo, afinidad con el curso frente a sus otros cursos, o su mejor tema.
- Generador propio `rnd3`: un PRNG por fila con semilla `(SEED ^ 0xc0d0c7) ^ fnv(clave)`. No consume `rnd` ni `rnd2`, y la persona local (que sube las notas de sus
  hijos) solo cambia los comentarios de esos hijos (prueba R5 de `libreta-datos.spec.ts`). El archivo `data/cuentas-prueba.local.json` no se leyó.
- Rutas nuevas: `GET /v1/students/:id/assessments`, `/conduct`, `/teacher-comments?bimester=`, con `AccessService.student` (ajeno 403, sin `x-guardian-id` 400)
  y consultas estrictas (400). `assessments` trae el promedio de la sección por curso como agregado (`aggregate` en la base), sin notas de otros alumnos.

### Digest
Anterior `ac63e1960d4811958d13067c5d2776f0673b19feb888e9fd4d4c7e36a917a7a4`. Nuevo `77dfe60b8bf6e3ec44e6107d0d10a2e6cf4db12526f0bf9aead498768437e07f`,
ahora fijado en `test/seed.spec.ts` (antes solo se comparaban dos siembras entre sí). Cambia porque faltan 187 notas y hay dos tablas nuevas (`Conduct`, `TeacherComment`).
La prueba se escribió con un valor de relleno; el rojo mostró el digest viejo (prueba de que nada había cambiado aún) y el valor se fijó tras el primer verde.

### Rojo (08:55, antes de implementar)
```
$ npx vitest run
   × R1 evaluaciones no rendidas > sin Result exactamente cuando el alumno faltó (justificada o no) el día de la evaluación
   × R2 conducta por bimestre (escala MINEDU) > una fila por alumno y bimestre, con la escala AD/A/B/C y el tutor de su sección
   × R3 comentarios del docente por curso y bimestre > coherente con el promedio del bimestre, su cambio y las evaluaciones no rendidas
   × R5 persona local intacta > con persona, el resto de conducta y comentarios no cambia
   × R7 notas > notas enteras de 0 a 20 para cada alumno y evaluación que rindió     (expected 4933 but got 5120)
   × R4 evaluaciones con o sin nota > todas las evaluaciones de sus cursos, con la nota o null si no la rindió   (expected 404 to be 200)
   × R4 autorización igual que las rutas existentes > conduct: apoderado ajeno 403, …   (expected 404 to be 403)
   × R9 siembra en SQLite > el digest de la semilla pública es el fijado   (Received: "ac63e196…a7a4")
   … (21 en total)
 Test Files  4 failed | 5 passed (9)
      Tests  21 failed | 94 passed (115)
```
### Verde (08:57)
```
$ npx vitest run
 ✓ test/dataset.spec.ts (29 tests)
 ✓ test/libreta-datos.spec.ts (11 tests)
 ✓ test/libreta-api.spec.ts (9 tests)
 ✓ test/seed.spec.ts (6 tests)
 … (9 archivos)
 Test Files  9 passed (9)
      Tests  115 passed (115)
$ npx tsc --noEmit -p tsconfig.json   (sin salida)
```
Ajuste entre medias: el primer verde de datos dejó solo 3 AD (con «AD solo sin nada en contra» casi nadie llega a cero tardanzas en 45 días); los umbrales
pasaron a los de arriba y la prueba de coherencia acepta AD con hasta 1 punto en contra. `npx prisma generate` se corrió una vez (en macOS Prisma borra y vuelve
a copiar el motor, así que el lms-mock vivo del 3100 siguió respondiendo 200 con el motor ya cargado).

## Correcciones de la libreta (27-nov, 09:30 a 09:43 Lima)
Pruebas nuevas: `test/correcciones-libreta.spec.ts` (15). `test/seed.spec.ts`: digest nuevo.

### Qué cambió
- **Una «X» real para apoderado-01.** Con la regla forzada anterior (primera falta sin justificar → rechazada, última → pendiente) ningún hijo tenía una
  falta de examen sin justificar a la vista: la del 18-nov de alu-01 nace pendiente y alu-02 no faltó a ningún examen. Regla nueva (después de todo
  sorteo y sin generador): si un hijo de apoderado-01 no tiene ya una falta sin justificar (o rechazada) en un día de examen del 4.º bimestre, su
  último día de examen en que asistió pasa a `falta` sin solicitud. Resultado: alu-01 y alu-02 faltan el 19-nov (examen de Aritmética) → una «X» cada uno;
  alu-01 conserva sus 5 «en revisión» del 18-nov y alu-02 la del 15-oct; las aprobadas siguen. Descarté volver rechazada la pendiente del 18-nov porque
  ese hijo perdía su ficha «en revisión». Prueba de que no se consumió `rnd` ni `rnd2`: el hash de asistencia + justificaciones + notas + evaluaciones de
  los otros 38 alumnos es el tomado con el dataset anterior (`796187…01b0`).
- **Comentario del tutor** armado con piezas (apertura según AD/A/B/C, asistencia si hubo tardanzas o faltas, una observación académica: tendencia del
  promedio general o curso más fuerte/más débil del bimestre, y a veces un cierre), con `rnd4` (semilla `SEED ^ 0x7e7710`, uno por fila). `rnd3` sigue
  decidiendo solo AD/A, así las calificaciones no se mueven (AD 27, A 99, B 31, C 3; antes A 101 y B 29: la falta nueva de los dos hijos).
  Umbral de la prueba: en el 4.º bimestre, como mucho 2 de 40 alumnos (5 %) comparten su comentario con otro. Lo justifico así: con miles de combinaciones
  y nombres de curso y conteos dentro, una repetición es casi imposible por azar; 2 deja margen para dos alumnos AD sin nada que contar que caigan en
  la misma apertura. Resultado real: 40 distintos de 40 (antes 21 distintos y 30 alumnos con comentario repetido; los dos hijos de apoderado-01
  tenían el mismo texto). Coherencia probada: un curso nombrado es el más fuerte o el más débil; «mejoró/bajó su rendimiento» solo si el promedio
  general cambió 1 punto o más; tardanzas y faltas solo si las hubo; B y C nombran la causa.
- **Comentarios de los docentes:** 6 aperturas por nivel (antes 4), tres formas de decir el cambio y más formas por rama; la segunda frase casi siempre
  nombra un tema o el curso. 4.º bimestre: 234 distintos de 240, 12 repetidos (umbral ≤ 12, 5 %; antes 28). Total 929 de 960 (antes 873).
- **Grado escolar** (`Student.grade`, contrato `Student.grade` opcional): regla peruana de matrícula, la edad al 31 de marzo fija el grado; desde los 17,
  «Egresado de secundaria». Semilla pública: 12 de 4.º, 13 de 5.º y 15 egresados. Persona local: `hijos[].grado` (texto) y `hijos[].nacimiento`
  (AAAA-MM-DD); con nacimiento y sin grado, el grado se deduce. En el esquema, `grade String @default("")`: sin default, `prisma db push` se negó a
  añadir la columna a la base ya sembrada del demo («Added the required column `grade` … 40 rows») y la primera re-siembra falló; la siembra lo llena siempre.

### Digest
Anterior `77dfe60b8bf6e3ec44e6107d0d10a2e6cf4db12526f0bf9aead498768437e07f`. Nuevo `42b9eb82acb8abe6b23f3f10de33ae809577506cb1106708ca1ed7026eb06bb4`.
Cambia por cuatro cosas: la columna `grade`, la falta del 19-nov de alu-01 y alu-02 (2 notas menos, su conducta y comentarios del 4.º bimestre),
y los textos nuevos de tutor y docentes.

### Rojo (09:30:31 -05)
```
$ npx vitest run test/correcciones-libreta.spec.ts
   × R10 … semilla pública: cada hijo de apoderado-01 tiene un examen visible faltado sin justificar (o rechazado)   (alu-01: expected 0 to be greater than 0)
   × R10 … con persona local: cada hijo de apoderado-01 tiene un examen visible faltado sin justificar (o rechazado)
   × R12 … en el último bimestre, a lo sumo 2 de 40 alumnos (5 %) comparten el comentario con otro   (expected 30 to be less than or equal to 2)
   × R12 … casi todos los comentarios dicen algo propio del alumno   (expected 32 to be greater than or equal to 36)
   × R13 … en el último bimestre, a lo sumo 5 % de los 240 comentarios se repiten   (expected 28 to be less than or equal to 12)
   × R14 … regla peruana / cada alumno trae su grado / persona local / la API devuelve el grado   (gradoPorNacimiento is not a function …)
 Test Files  1 failed (1)
      Tests  9 failed | 6 passed (15)
```
### Verde
```
09:33:13  npx vitest run                     →  Test Files 10 passed (10) · Tests 130 passed (130)    (antes 115)
          npx tsc --noEmit -p tsconfig.json  →  sin salida
10:16:59  npx vitest run (tras el @default)  →  Tests 130 passed (130)
```
Con la persona local activa (cargada por `loadCuentas`, sin leer ni imprimir el archivo): alu-01 «X» en cur-arit 19-nov, 5 en revisión, 3.º de secundaria;
alu-02 «X» en cur-arit 19-nov, 1 en revisión, 5.º de primaria.
