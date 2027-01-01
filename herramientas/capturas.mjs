// Capturas de las vistas fijas: [PROYECTO=la-femu] scripts/turno.sh node herramientas/capturas.mjs <carpeta> [vista,vista|todas] [vacio|amueblado|ambos] [alta|media] [ancho×alto]
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { VISTAS } from './vistas.js';

const [dir = 'capturas', cuales = 'todas', estado = 'ambos', calidad = 'alta', tam = '1280x800'] = process.argv.slice(2), [w, h] = tam.split('x').map(Number), proyecto = process.env.PROYECTO ?? 'nelson-mandela';
const vistas = cuales === 'todas' ? Object.keys(VISTAS[proyecto]) : cuales.split(',');
fs.mkdirSync(dir, { recursive: true });
const vite = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' }); await vite.listen();
const nav = await chromium.launch({ channel: 'chrome', args: [...(process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-angle=vulkan', '--enable-features=Vulkan']), '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const p = await nav.newPage({ viewport: { width: w, height: h } }); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.type(), m.text().slice(0, 1500))); p.on('pageerror', (e) => console.log('ERROR', e.stack));
  await p.goto(`http://127.0.0.1:${vite.httpServer.address().port}/herramientas/escena.html?limpia&id=${proyecto}&px=1&calidad=${calidad}${process.env.EXTRA ?? ''}`);
  await p.waitForFunction(() => window.prueba, null, { timeout: 90000 }); await p.evaluate(() => { window.quieto = true; }); await p.waitForTimeout(100);
  console.log('carga', Math.round(await p.evaluate(() => prueba.carga)), 'ms');
  for (const m of estado === 'ambos' ? [false, true] : [estado === 'amueblado']) {
    await p.evaluate((v) => prueba.muebles(v), m);
    for (const v of vistas) {
      const i = await p.evaluate(async (n) => { prueba.ver(n); prueba.dibujar(10); await new Promise((r) => requestAnimationFrame(r)); prueba.dibujar(10); return prueba.info(); }, v);
      await p.screenshot({ path: path.join(dir, `${v}-${m ? 'amueblado' : 'vacio'}.jpg`), type: 'jpeg', quality: 90 }); console.log(v, m ? 'amueblado' : 'vacío', JSON.stringify(i));
    }
  }
} finally { await nav.close(); await vite.close(); }
process.exit(0);
