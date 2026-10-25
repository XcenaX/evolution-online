# Evolution Online in one container: the built web client + the game server (Fastify + socket.io) on one port.
# The packages are TypeScript sources run by tsx, so there is no server build step.
FROM node:22-alpine
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
WORKDIR /app

# dependencies first (cached while only the code changes)
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/bots/package.json packages/bots/
COPY packages/engine/package.json packages/engine/
COPY packages/protocol/package.json packages/protocol/
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm --filter @evo/web build

ENV NODE_ENV=production PORT=3200 WEB_DIR=/app/apps/web/dist ROOMS_DIR=/app/data/runtime/rooms
# saved rooms survive a restart of the container
VOLUME /app/data/runtime
EXPOSE 3200
WORKDIR /app/apps/server
CMD ["pnpm", "start"]
