// The server: Fastify (health, room peek, the built web client) + socket.io rooms.
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { Server } from 'socket.io';
import { normalizeRoomCode } from '@evo/protocol';
import { RoomManager, type RoomManagerOptions } from './rooms.js';
import { attachSockets, type EvoServer } from './sockets.js';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export interface AppOptions {
  /** Built web client served at / (default: apps/web/dist when it exists). */
  webDir?: string;
  rooms?: RoomManagerOptions;
  logger?: boolean;
}

export async function buildApp(o: AppOptions = {}) {
  const rooms = new RoomManager(o.rooms);
  const restored = rooms.restore();
  const app = Fastify({ logger: o.logger ?? false });
  const io: EvoServer = new Server(app.server, { serveClient: false, pingInterval: 10_000, pingTimeout: 15_000 });
  attachSockets(io, rooms);
  rooms.start();

  app.get('/api/health', async () => ({ ok: true, rooms: rooms.rooms.size }));
  app.get<{ Params: { code: string } }>('/api/room/:code', async (req, reply) => {
    const code = normalizeRoomCode(req.params.code);
    reply.header('cache-control', 'no-store');
    return code ? rooms.peek(code) : { exists: false };
  });

  const webDir = o.webDir ?? resolve(REPO_ROOT, 'apps/web/dist');
  if (existsSync(webDir)) {
    await app.register(fastifyStatic, {
      root: webDir,
      setHeaders: (res, path) => {
        res.setHeader('cache-control', path.includes('/assets/') || path.includes('\\assets\\') ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
    // single-page app: any other GET shows the client (so /?room=CODE and deep links work)
    app.setNotFoundHandler((req, reply) =>
      req.method === 'GET' && !req.url.startsWith('/api/') && !req.url.startsWith('/socket.io') ? reply.header('cache-control', 'no-cache').sendFile('index.html') : reply.code(404).send({ error: 'not found' }),
    );
  }

  app.addHook('onClose', async () => {
    rooms.close();
    await new Promise<void>((done) => io.close(() => done()));
  });

  return { app, io, rooms, restored, webDir: existsSync(webDir) ? webDir : null };
}
