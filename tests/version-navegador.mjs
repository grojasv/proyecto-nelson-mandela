// scripts/turno.sh node tests/version-navegador.mjs [vistas | casos]   Los mandos «Hoy | Cocina abierta» y «Mesa» en el visor.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const parte = process.argv[2], toca = (k) => !parte || parte === k, dir = 'capturas/version'; mkdirSync(dir, { recursive: true });
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' }); await server.listen();
const raiz = server.resolvedUrls.local[0], url = raiz + 'la-femu/';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-features=Vulkan', '--use-angle=' + (process.platform === 'darwin' ? 'metal' : 'vulkan')] });
const errores = [];
async function abrir(direccion, viewport, movil = true) {
  const contexto = await browser.newContext({ viewport, hasTouch: movil, isMobile: movil }), p = await contexto.newPage(); p.setDefaultTimeout(9000);
  p.on('pageerror', (e) => { errores.push(e.stack); console.log(e.stack); });
  await p.goto(direccion); await p.evaluate(() => visor.listo); if (await p.locator('#consejo').isVisible()) await p.locator('#entendido').click();
  return p;
}
const quieta = (p) => p.waitForFunction(() => document.getElementById('cargandoMuebles').hidden && !document.getElementById('vista').getAnimations().length), espera = (p, ms) => p.waitForTimeout(ms);
const pulsar = async (p, nombre) => { await p.getByRole('button', { name: nombre, exact: true }).click(); await espera(p, 750); await quieta(p); };
/** Ningún mando pisa a otro y todos se pueden tocar. */
async function ordenado(p, donde) {
  const mal = await p.evaluate(() => {
    const q = ['#variantes', '#posiciones', '#cambia', 'nav', '#palanca', '#guia', '#lectura', '#mini', '#ajustes', '#instrumento', 'header>*', '.pl-ficha', '.pl-controles', '.pl-escala'].flatMap((s) => [...document.querySelectorAll(s)]).filter((e) => e.checkVisibility() && e.getClientRects().length).map((e) => [e.id || e.className, e.getBoundingClientRect()]), r = [];
    for (const [n, a] of q) { if (a.left < 0 || a.right > innerWidth || a.top < 0 || a.bottom > innerHeight) r.push(n + ' se sale'); for (const [m, b] of q) if (n < m && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) r.push(n + ' pisa ' + m); }
    for (const b of document.querySelectorAll('#version button')) if (b.checkVisibility()) { const a = b.getBoundingClientRect(); if (a.height < 43.5) r.push(b.textContent + ' bajo'); if (b.scrollWidth > b.clientWidth + 1) r.push(b.textContent + ' cortado'); }
    return r;
  });
  if (mal.length) { console.log(donde, mal); errores.push(donde + ': ' + mal.join(', ')); }
}
const tamanos = { movil: { width: 390, height: 844 }, apaisado: { width: 844, height: 390 }, escritorio: { width: 1280, height: 800 } };

// Las cuatro vistas, en los tres tamaños y en las tres versiones
if (toca('vistas')) await Promise.all(Object.entries(tamanos).map(async ([nombre, viewport]) => {
  const p = await abrir(url, viewport, nombre !== 'escritorio');
  const foto = async (n) => { await ordenado(p, `${nombre} ${n}`); await p.screenshot({ path: `${dir}/${nombre}-${n}.png` }); };
  for (const version of ['hoy', 'isla', 'peninsula']) {
    await p.evaluate(() => visor.irA('paseo'));
    if (version !== 'hoy') {
      const antes = (await p.evaluate(() => visor.estado())).camara;
      await pulsar(p, version === 'isla' ? 'Cocina abierta' : 'Península');
      const ahora = (await p.evaluate(() => visor.estado())).camara; assert.ok(Math.hypot(...ahora.p.map((v, i) => v - antes.p[i])) < 0.6); assert.equal(ahora.rumbo, antes.rumbo);
      assert.deepEqual(await p.evaluate(() => visor.version()), { variante: 'cocina-abierta', posicion: version });
      assert.equal(new URL(p.url()).search, `?version=cocina-abierta&mesa=${version}`);
    }
    for (const modo of ['paseo', 'maqueta', 'plano', 'recorrido']) {
      await p.evaluate((m) => { visor.irA(m); if (m === 'recorrido') document.getElementById('pausa').click(); }, modo); await espera(p, 450);
      await foto(`${version}-${modo}`);
    }
  }
  await p.evaluate(() => visor.irA('plano')); await p.locator('#medir').click(); await espera(p, 300); await foto('peninsula-medir'); await p.locator('#medir').click();
  await p.locator('#cambia').click(); assert.equal(await p.locator('#contenido ul.obra').count(), 4); await espera(p, 200); await p.screenshot({ path: `${dir}/${nombre}-que-cambia.png` }); await p.locator('#cerrar').click(); await espera(p, 100);
  await p.evaluate(() => visor.irA('paseo')); await pulsar(p, 'Hoy'); assert.equal(new URL(p.url()).search, '');
  await p.close();
}));

if (toca('casos')) await Promise.all([
  (async () => { // el enlace abre la versión; lo desconocido, hoy; lo último que se pide es lo que queda
    const p = await abrir(url + '?version=cocina-abierta&mesa=peninsula', tamanos.movil);
    assert.equal((await p.evaluate(() => visor.version())).posicion, 'peninsula');
    await p.evaluate(() => { visor.elegirVersion({}); visor.elegirVersion({ variante: 'cocina-abierta', posicion: 'isla' }); visor.elegirVersion({}); visor.elegirVersion({ variante: 'cocina-abierta', posicion: 'isla' }); });
    await espera(p, 600); await quieta(p); assert.equal(new URL(p.url()).searchParams.get('mesa'), 'isla');
    await p.goto(url + '?version=otra&mesa=isla'); await p.evaluate(() => visor.listo); assert.deepEqual(await p.evaluate(() => visor.version()), {});
    await p.close();
  })(),
  (async () => { // de pie donde irá la mesa: al cambiar se aparta al sitio libre más cercano
    const p = await abrir(url + '?version=cocina-abierta&mesa=peninsula', tamanos.movil);
    await p.evaluate(() => visor.ponerCamara({ p: [2.75, 1.85, 1.55], R: [[0, 1, 0], [0, 0, -1], [-1, 0, 0]], fovVertical: 70 })); await p.evaluate(() => visor.irA('paseo'));
    await pulsar(p, 'Isla'); const q = (await p.evaluate(() => visor.estado())).camara.p; assert.ok(!(q[0] > 2.2 && q[0] < 3 && q[1] > 1.7 && q[1] < 3.7), String(q));
    await p.close();
  })(),
  (async () => { // una propuesta recuerda su versión, y el borrador de cada versión es suyo
    const p = await abrir(url, tamanos.movil);
    const medir = async () => { await p.evaluate(() => visor.irA('plano')); await p.locator('#medir').click(); await p.selectOption('#direccion', 'fondo'); const q = await p.evaluate(() => { const k = new DOMPoint(480, -50).matrixTransform(document.querySelector('.pl-svg').getScreenCTM()); return [k.x, k.y]; }); await p.touchscreen.tap(...q); await p.locator('#medir').click(); };
    await medir(); assert.equal(await p.evaluate(() => visor.estado().medidas.length), 1);
    await pulsar(p, 'Cocina abierta'); assert.equal(await p.evaluate(() => visor.estado().medidas.length), 0); await pulsar(p, 'Península');
    await p.locator('#menu').click(); await p.locator('#abrir-propuestas').click(); await p.getByRole('button', { name: 'Guardar propuesta' }).click();
    const guardada = await p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('arq:propuestas:v1:la-femu')))[0]); assert.deepEqual(guardada.reforma, { variante: 'cocina-abierta', posicion: 'peninsula' });
    await p.locator('#cerrar').click(); await espera(p, 200); await pulsar(p, 'Hoy');
    await p.locator('#menu').click(); await p.locator('#abrir-propuestas').click(); await p.getByRole('button', { name: 'Abrir', exact: true }).click(); await espera(p, 500); await quieta(p);
    assert.deepEqual(await p.evaluate(() => visor.version()), guardada.reforma);
    await p.close();
  })(),
  (async () => { // sin variantes no hay mandos
    const p = await abrir(raiz + 'nelson-mandela/?version=cocina-abierta', tamanos.movil);
    assert.equal(await p.locator('#version').isVisible(), false); await p.screenshot({ path: `${dir}/nelson-mandela.png` }); await p.close();
  })(),
]);
await browser.close(); await server.close();
if (errores.length) { console.log(errores.length + ' fallos'); process.exit(1); }
console.log('Versiones OK'); process.exit(0);
