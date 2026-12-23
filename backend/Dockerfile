# The API. Build it from the repo root, because the lockfile covers both workspaces:
#   docker compose -f docker-compose.prod.yml build
FROM node:22-bookworm-slim

# Prisma's migration engine needs OpenSSL.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
# Dev dependencies stay in: `prisma` is one, and it applies migrations on start.
# Scripts wait until the schema is copied, as postinstall runs `prisma generate`.
RUN npm ci -w backend --ignore-scripts --no-audit --no-fund && npm cache clean --force

COPY backend/ backend/
WORKDIR /app/backend
# Generating reads prisma.config.ts, which wants an address but doesn't connect to it.
RUN DATABASE_URL=postgres://build:build@localhost:5432/build /app/node_modules/.bin/prisma generate

ENV NODE_ENV=production PORT=4000
USER node
EXPOSE 4000
CMD ["sh", "-c", "/app/node_modules/.bin/prisma migrate deploy && exec node src/index.ts"]
