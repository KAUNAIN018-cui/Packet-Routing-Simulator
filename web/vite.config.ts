/// <reference types="vitest/config" />
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const src = fileURLToPath(new URL('./src', import.meta.url));
// shortcut: until the storage branch is merged, `@/storage` resolves to a fallback that
// rejects every call. Delete src/storage-fallback/ once web/src/storage/ exists on main.
const storage = existsSync(`${src}/storage/index.ts`)
  ? `${src}/storage/index.ts`
  : `${src}/storage-fallback/index.ts`;

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@\/storage$/, replacement: storage },
      { find: /^@\//, replacement: `${src}/` },
    ],
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
  },
});
