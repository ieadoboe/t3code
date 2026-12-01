# Runs the fork's T3 server headless on Railway. The final stage carries only the server bundle,
# its production dependencies, the built web app and the Claude Code CLI.
FROM node:26.13.1-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@12.14.0
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm exec vp run --filter @t3tools/web build && pnpm exec vp run --filter t3 build:bundle
# The server serves the web app from dist/client next to its bundle.
RUN pnpm --filter t3 deploy --prod --legacy --config.allow-unused-patches=true /out && cp -r apps/web/dist /out/dist/client

FROM node:26.13.1-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
# Claude Code CLI for the master chat; it signs in with CLAUDE_CODE_OAUTH_TOKEN from `claude setup-token`.
# 2.1.321 or later is needed for Claude Fable 5.2.
RUN npm install -g @anthropic-ai/claude-code@2.1.333
COPY --from=build /out /app
# T3's data (statev2.sqlite and settings) lives on the Railway volume mounted at /data.
ENV NODE_ENV=production
CMD ["sh", "-c", "node dist/bin.mjs serve --host 0.0.0.0 --port ${PORT:-8080} --base-dir /data"]
