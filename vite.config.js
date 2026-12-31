import { defineConfig } from 'vite';
import fs from 'node:fs';
import { resolve } from 'node:path';

const proyectos = JSON.parse(fs.readFileSync(new URL('./proyectos/indice.json', import.meta.url)));
export default defineConfig({
  appType: 'mpa',
  build: {
    target: 'es2022',
    rollupOptions: { input: { portada: resolve('index.html'), ...Object.fromEntries(proyectos.map((p) => [p.id, resolve(p.id, 'index.html')])) } },
  },
});
