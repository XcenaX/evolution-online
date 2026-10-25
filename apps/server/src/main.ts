import { resolve } from 'node:path';
import { REPO_ROOT, buildApp } from './app.js';

const port = Number(process.env.PORT ?? 3200);
const roomsDir = process.env.ROOMS_DIR ?? resolve(REPO_ROOT, 'data/runtime/rooms');

const { app, restored, webDir } = await buildApp({ webDir: process.env.WEB_DIR, rooms: { dir: roomsDir }, logger: process.env.LOG === '1' });
await app.listen({ port, host: '0.0.0.0' });
console.log(`Evolution server on :${port} | web: ${webDir ?? 'not built (dev: use the vite server)'} | rooms dir: ${roomsDir} | restored rooms: ${restored}`);

const shutdown = async () => {
  await app.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
