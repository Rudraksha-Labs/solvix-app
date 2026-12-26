# syntax=docker/dockerfile:1
# One image runs as the application (the default command), the worker (node dist/worker.cjs) or
# the migrate step (node dist/migrate.cjs). Install and build with the full Node image; ship
# only the node binary, the standalone server, the two bundles and the migrations. npm, pnpm and
# the build's node_modules never reach the final image. Keep NODE_IMAGE's Alpine release and
# RUNTIME_IMAGE the same: node links to its libstdc++.
ARG NODE_IMAGE=node:22.23.4-alpine3.24
ARG RUNTIME_IMAGE=alpine:3.24

FROM ${NODE_IMAGE} AS base
ENV PNPM_HOME=/pnpm \
    PATH="/pnpm:$PATH" \
    NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --ignore-scripts

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

FROM ${NODE_IMAGE} AS node

FROM ${RUNTIME_IMAGE} AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
RUN apk add --no-cache libstdc++ \
    && addgroup -g 1000 -S node \
    && adduser -u 1000 -S -G node -H node
COPY --from=node /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
# Owned by root: the node user can read the server but never change it.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build /app/dist ./dist
COPY --from=build /app/drizzle ./drizzle
# The only place Next.js may write at run time: its cache.
RUN mkdir -p .next/cache && chown node:node .next/cache
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then((r)=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server.js"]
