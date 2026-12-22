import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// GitHub Pages serves the repo at https://<user>.github.io/pizza-man/
export default defineConfig(({ mode }) => ({
  base: mode === 'single' ? './' : '/pizza-man/',
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  build: {
    // Vite 8 defaults to Safari 16.4+; keep supporting older iPhones as before
    target: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14'],
    ...(mode === 'single' ? { assetsInlineLimit: 100000000 } : {}),
  },
}));
