# Imagen del portal `step` (Next.js standalone). Construir desde la raíz: docker build -t step-web .
# D41: la puerta de pruebas no existe aquí: NODE_ENV=production y no se define STEP_TEST_AUTH.

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund && npm cache clean --force

FROM node:22-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY package.json next.config.ts tsconfig.json postcss.config.mjs ./
COPY contracts/lms.ts ./contracts/lms.ts
COPY src ./src
COPY prompts ./prompts
RUN npm run build

FROM node:22-alpine AS runtime
RUN addgroup -S step && adduser -S step -G step
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
# El standalone trae solo los node_modules que la app usa; static se copia aparte.
COPY --from=build --chown=step:step /app/.next/standalone ./
COPY --from=build --chown=step:step /app/.next/static ./.next/static
USER step
EXPOSE 3000
CMD ["node", "server.js"]
