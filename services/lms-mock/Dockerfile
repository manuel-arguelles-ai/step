# Construir desde la raíz del repositorio (el contexto incluye contracts/):
#   docker build -f services/lms-mock/Dockerfile -t step-lms-mock .
# Ejecutar:
#   docker run --rm -p 3100:3100 -e LMS_SERVICE_KEY=<clave> step-lms-mock

# ---- Etapa 1: compilar y sembrar la base (los datos son simulados y deterministas, así que la imagen ya los trae) ----
FROM node:22-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app/services/lms-mock
COPY services/lms-mock/package.json services/lms-mock/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY contracts/lms.ts /app/contracts/lms.ts
# contracts/ no tiene node_modules propio en la imagen: resuelve zod con el del servicio
RUN ln -s /app/services/lms-mock/node_modules /app/contracts/node_modules
COPY services/lms-mock/tsconfig.json ./
COPY services/lms-mock/prisma ./prisma
COPY services/lms-mock/src ./src
RUN npx prisma generate && npx tsc -p tsconfig.json
# D06: SQLite propia del servicio; la creo y siembro aquí para no necesitar el CLI de Prisma en producción
ENV DATABASE_URL=file:/app/data/lms.db
RUN mkdir -p /app/data && npx prisma db push --skip-generate && node dist/services/lms-mock/prisma/seed-cli.js
RUN npm prune --omit=dev

# ---- Etapa 2: ejecución sin root ----
FROM node:22-alpine AS runtime
RUN apk add --no-cache openssl \
 && addgroup -S lms && adduser -S lms -G lms
WORKDIR /app/services/lms-mock
ENV NODE_ENV=production PORT=3100 DATABASE_URL=file:/app/data/lms.db
COPY --from=build --chown=lms:lms /app/services/lms-mock/node_modules ./node_modules
COPY --from=build --chown=lms:lms /app/services/lms-mock/dist ./dist
COPY --from=build --chown=lms:lms /app/data /app/data
USER lms
EXPOSE 3100
# La clave LMS_SERVICE_KEY no tiene valor por defecto: se pasa al ejecutar el contenedor.
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3100/v1/health || exit 1
CMD ["node", "dist/services/lms-mock/src/main.js"]
