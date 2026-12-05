/// <reference types="vitest/config" />
import { createReadStream, existsSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const src = fileURLToPath(new URL('./src', import.meta.url));
const engineDir = fileURLToPath(new URL('./public/engine', import.meta.url));

// Vite's dev server refuses to let source code import JS from public/, so serve the
// prebuilt WASM engine as raw static files in dev, like the production build does.
const serveEngine: Plugin = {
  name: 'serve-wasm-engine',
  configureServer(server) {
    server.middlewares.use('/engine', (req, res, next) => {
      const file = `${engineDir}/${basename((req.url ?? '').split('?')[0] ?? '')}`;
      if (!/\.(js|wasm)$/.test(file) || !existsSync(file)) return next();
      res.setHeader('Content-Type', file.endsWith('.wasm') ? 'application/wasm' : 'text/javascript');
      createReadStream(file).pipe(res);
    });
  },
};

export default defineConfig({
  plugins: [react(), serveEngine],
  resolve: {
    alias: [{ find: /^@\//, replacement: `${src}/` }],
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
  },
});
