import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  root: 'src/renderer',
  build: {
    outDir: '../../dist/renderer',
    emptyOutDir: true,
  },
  resolve: {
    alias: {
      '@common': path.resolve(__dirname, '../../packages/common/src'),
      '@skill-graph': path.resolve(__dirname, '../../packages/skill-graph/src'),
      '@executor': path.resolve(__dirname, '../../packages/executor/src'),
    }
  },
  server: {
    port: 3000,
  }
}); 