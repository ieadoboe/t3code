# Runs the fork's T3 server headless on Railway. Untested: build it once locally before deploying.
FROM node:26.13.1-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@12.14.0
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm exec vp run --filter @t3tools/web build && pnpm exec vp run --filter t3 build:bundle

FROM node:26.13.1-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=build /app /app
# T3's data (statev2.sqlite and settings) lives on the Railway volume mounted at /data.
ENV NODE_ENV=production
CMD ["sh", "-c", "node apps/server/dist/bin.mjs serve --host 0.0.0.0 --port ${PORT:-8080} --base-dir /data"]
