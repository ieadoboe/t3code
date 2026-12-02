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
# tini reaps the agents' child processes; git is for agents' repositories.
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates tini \
  && rm -rf /var/lib/apt/lists/*
# Claude Code CLI for the master chat; it signs in with CLAUDE_CODE_OAUTH_TOKEN from `claude setup-token`.
# 2.1.321 or later is needed for Claude Fable 5.2.
RUN npm install -g @anthropic-ai/claude-code@2.1.333
# The server and every agent run as this unprivileged user, never as root.
RUN groupadd --gid 10001 t3 && useradd --uid 10001 --gid t3 --create-home --home-dir /home/t3 t3
COPY --from=build /out /app
COPY infra/fork-railway/entrypoint.sh /usr/local/bin/t3-entrypoint
# T3's data and Claude Code's settings live on the Railway volume mounted at /data, so they persist.
# Marks this server as hosted: the Master chat gets no terminal here.
ENV NODE_ENV=production CLAUDE_CONFIG_DIR=/data/claude T3CODE_HOSTED=1
ENTRYPOINT ["tini", "--", "/usr/local/bin/t3-entrypoint"]
