# syntax=docker/dockerfile:1

ARG NODE_IMAGE=node:24-trixie-slim

# ---- base: Node + pnpm (via corepack, version pinned in package.json) ----
FROM ${NODE_IMAGE} AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /app

# ---- dev: toolchain for the devcontainer (source is bind-mounted) ----
FROM base AS dev
RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates curl procps postgresql-client \
 && rm -rf /var/lib/apt/lists/*
# Runs as root on purpose: the workspace on the devbox is root-owned (/root/hsm-chatbot/...),
# so a non-root user could not write dist/ or node_modules/. The runtime image is non-root.
CMD ["sleep", "infinity"]

# ---- deps: full install, cached on the lockfile ----
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# ---- build: compile TypeScript ----
FROM deps AS build
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN pnpm build

# ---- prod-deps: runtime dependencies only ----
FROM base AS prod-deps
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --prod

# ---- runtime: small image, non-root. APP_ROLE=api|worker picks the process role ----
FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production \
    APP_ROLE=api \
    PORT=3000
WORKDIR /app
COPY --chown=node:node package.json ./
COPY --chown=node:node --from=prod-deps /app/node_modules ./node_modules
COPY --chown=node:node --from=build /app/dist ./dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "if(process.env.APP_ROLE==='worker')process.exit(0);fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "dist/main.js"]
