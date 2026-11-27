# syntax=docker/dockerfile:1

# ---------- Etapa 1: dependencias ----------
FROM node:22-bookworm-slim AS dependencias
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

# ---------- Etapa 2: compilación ----------
FROM dependencias AS compilacion
COPY . .
# La compilación no necesita una base de datos real
ENV NEXT_TELEMETRY_DISABLED=1 DATABASE_URL="postgresql://build:build@localhost:5432/build"
RUN npx prisma generate && npm run build \
    && npm prune --omit=dev \
    && npx prisma generate

# ---------- Etapa 3: ejecución ----------
FROM node:22-bookworm-slim AS ejecucion
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=compilacion --chown=node:node /app/package.json /app/package-lock.json /app/next.config.mjs /app/jsconfig.json ./
COPY --from=compilacion --chown=node:node /app/node_modules ./node_modules
COPY --from=compilacion --chown=node:node /app/.next ./.next
COPY --from=compilacion --chown=node:node /app/prisma ./prisma
COPY --from=compilacion --chown=node:node /app/src ./src
COPY --chown=node:node docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/entrypoint.sh && chmod +x /usr/local/bin/entrypoint.sh
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/login').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["entrypoint.sh"]
CMD ["npm", "start"]
