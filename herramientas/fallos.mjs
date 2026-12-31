// ¿Aguanta la escena si no llega un archivo? Corta descargas a propósito: scripts/turno.sh node herramientas/fallos.mjs [carpeta]
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';

const dir = process.argv[2] ?? 'capturas/fallos'; fs.mkdirSync(dir, { recursive: true });
const CASOS = { // nombre: [qué se corta, vista, con muebles]
  hojas: [/laminas\.webp/, 'terraza'], cielo: [/cielo\.webp/, 'terraza'], planta: [/planta\.bin/, 'salon', true], suelo: [/roble(_n)?\.webp/, 'salon'], medias: [/texturas\.json/, 'salon'],
  'sin-luz': [/luz\.json/, 'salon'], 'luz-vacio': [/fijo-vacio\.webp/, 'salon'], 'luz-amueblado': [/fijo-amueblado\.webp/, 'salon', true], 'luz-piso': [/fijo-(vacio|amueblado)(-media)?\.webp/, 'cocina'], 'luz-muebles': [/mueble\.(webp|bin)/, 'salon', true],
  'luz-exterior': [/\/ext(-sitio)?\.(webp|bin)/, 'terraza'], vertices: [/fijo-(vacio|amueblado)\.bin/, 'cocina'], todo: [/\/escena\/.*\.(webp|bin|json)$/, 'salon', true],
};
const vite = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' }); await vite.listen();
const nav = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }); let mal = 0;
try {
  for (const [n, [que, vista, muebles = false]] of Object.entries(CASOS)) {
    const p = await nav.newPage({ viewport: { width: 640, height: 400 } }), errores = [], pedidos = {}; p.on('pageerror', (e) => errores.push(e.message));
    await p.route((u) => que.test(u.pathname), (r) => { const k = path.basename(r.request().url()); pedidos[k] = (pedidos[k] ?? 0) + 1; return r.abort(); });
    await p.goto(`http://127.0.0.1:${vite.httpServer.address().port}/herramientas/escena.html?limpia&px=1&vista=${vista}`);
    const listo = await p.waitForFunction(() => window.prueba, null, { timeout: 20000 }).catch(() => null); let i = null;
    if (listo) { i = await p.evaluate(async (m) => { window.quieto = true; await prueba.muebles(m); prueba.dibujar(0); await new Promise((r) => requestAnimationFrame(r)); prueba.dibujar(0); return prueba.info(); }, muebles); await p.screenshot({ path: path.join(dir, n + '.jpg'), type: 'jpeg', quality: 85 }); }
    const bien = !!listo && !errores.length && i.triangulos > 10000 && Object.values(pedidos).length && Object.values(pedidos).every((v) => v >= 3); if (!bien) mal++;
    console.log(bien ? 'bien' : 'MAL ', n, JSON.stringify(pedidos), i?.triangulos ?? '', errores.join(' | ')); await p.close();
  }
} finally { await nav.close(); await vite.close(); }
process.exit(mal ? 1 : 0);
