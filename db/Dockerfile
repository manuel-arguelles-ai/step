# Servicio `migrate` (un solo uso): corre db/migrate.ts. Contexto: db/. Sin vitest ni typescript: solo pg y tsx.
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm install --no-save --no-audit --no-fund tsx@4 && npm cache clean --force
COPY migrate.ts conexion.ts roles.sql ./
COPY migrations ./migrations
USER node
CMD ["npx", "tsx", "migrate.ts"]
