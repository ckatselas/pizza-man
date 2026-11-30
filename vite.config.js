import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// GitHub Pages serves the repo at https://<user>.github.io/pizza-man/
export default defineConfig(({ mode }) => ({
  base: mode === 'single' ? './' : '/pizza-man/',
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  build: mode === 'single' ? { assetsInlineLimit: 100000000 } : {},
}));
