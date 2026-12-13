import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { vibeDesign } from 'vibe-design/vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// en développement, l'API et les pages de scan (/t/<id>) viennent du serveur Node (npm run dev)
const api = `http://127.0.0.1:${process.env.API_PORT || 3240}`;

export default defineConfig({
  root: here,
  plugins: [react(), tailwindcss(), vibeDesign({ app: 'nfc-manager' })],
  resolve: { alias: { '@': path.join(here, 'src') } },
  build: { outDir: path.join(here, '..', 'dist'), emptyOutDir: true, chunkSizeWarningLimit: 800 },
  server: { proxy: { '/api': api, '/t/': api } },
});
