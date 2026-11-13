import { defineConfig } from 'vite';
import { cloudflare } from '@cloudflare/vite-plugin';

// One dev server for the page and the room (the Worker runs inside Vite through the Cloudflare plugin).
// The rules live next door in ../cabin-crew-core and are imported by relative path, by the page and by the Worker.
export default defineConfig({
  plugins: [cloudflare()],
  publicDir: 'assets',
  server: { port: 5175, strictPort: true, fs: { allow: ['..'] } },
  environments: {
    client: {
      build: {
        rollupOptions: {
          output: { manualChunks: (id) => (id.includes('node_modules/three/') ? 'three' : undefined) },
        },
      },
    },
  },
});
