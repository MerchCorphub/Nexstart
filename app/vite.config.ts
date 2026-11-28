import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
// The live site is served by GitHub Pages at https://merchcorphub.github.io/Nexstart/
// (override with VITE_BASE=/ for a root-domain host such as nexstart.app).
export default defineConfig(({ command }) => ({
  base: command === 'build' ? process.env.VITE_BASE ?? '/Nexstart/' : '/',
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
}));
