import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the game server (apps/server, port 3200) is reached through the vite dev server.
const server = process.env.EVO_SERVER ?? 'http://localhost:3200';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/socket.io': { target: server, ws: true },
      '/api': { target: server },
    },
  },
});
