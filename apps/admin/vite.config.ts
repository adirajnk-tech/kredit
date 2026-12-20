import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The portal is a static site. Host it on its own unlinked URL (Cloudflare Pages behind
// Cloudflare Access), never inside the public website. See apps/admin/README.md.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: { outDir: 'dist', sourcemap: false },
  server: { port: 5174, strictPort: true },
});
