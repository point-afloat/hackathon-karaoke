# The market server as one image (for Sliplane or any Docker host). No secret is baked in: the GitHub settings, SESSION_SECRET, MARKET_TOKEN,
# MARKET_PLAYERS and the rest are environment variables at run time; the day and the databases live in the /data volume.

FROM node:24-slim AS build
WORKDIR /app
RUN corepack enable
# the manifests first, so the install layer is cached until a dependency changes
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/hook/package.json apps/hook/
COPY apps/server/package.json apps/server/
COPY apps/viewer/package.json apps/viewer/
COPY packages/shared/package.json packages/shared/
COPY packages/sim/package.json packages/sim/
RUN pnpm install --frozen-lockfile
COPY . .
# the viewer is plain TypeScript compiled for the browser; dist is not in git
RUN pnpm --filter @market/viewer build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    DAY_FILE=/data/day.jsonl \
    BRIEFS_DB=/data/briefs.db \
    AVATARS_DB=/data/avatars.db \
    TOMBOLA_DB=/data/tombola.db
# the server runs from source with tsx and serves the viewer, the hook files and the rules file from this tree
COPY --from=build --chown=node:node /app /app
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
CMD ["node", "--import", "tsx", "apps/server/src/main.ts"]
