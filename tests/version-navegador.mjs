// scripts/turno.sh node tests/version-navegador.mjs [vistas | casos | bruto]   Los mandos de la versión en el visor.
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
/** Toca una estancia en el plano, donde no haya nada encima. */
async function tocarEstancia(p, id) {
  const q = await p.evaluate((k) => {
    const r = document.querySelector(`.pl-espacio[data-espacio="${k}"]`).getBoundingClientRect();
    for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) { const x = r.x + r.width * i / 20, y = r.y + r.height * j / 20; if (document.elementFromPoint(x, y)?.closest('.pl-espacio')?.dataset.espacio === k) return [x, y]; }
  }, id);
  assert.ok(q, 'se puede tocar ' + id); await p.touchscreen.tap(...q); await p.locator('.pl-ficha').waitFor(); await espera(p, 250);
}
/** Ningún mando pisa a otro y todos se pueden tocar. */
async function ordenado(p, donde) {
  const mal = await p.evaluate(() => {
    const q = ['#variantes', '#posiciones', '#cambia', 'nav', '#palanca', '#guia', '#lectura', '#mini', '#ajustes', '#instrumento', 'header>*', '.pl-ficha', '.pl-controles', '.pl-escala'].flatMap((s) => [...document.querySelectorAll(s)]).filter((e) => e.checkVisibility() && e.getClientRects().length).map((e) => [e.id || e.className, e.getBoundingClientRect()]), r = [];
    for (const [n, a] of q) { if (a.left < 0 || a.right > innerWidth || a.top < 0 || a.bottom > innerHeight) r.push(n + ' se sale'); for (const [m, b] of q) if (n < m && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) r.push(n + ' pisa ' + m); }
    for (const b of document.querySelectorAll('#version button')) if (b.checkVisibility()) { const a = b.getBoundingClientRect(); if (a.height < 43.5 || a.width < 43.5) r.push(b.textContent + ' pequeño'); if (b.scrollWidth > b.clientWidth + 1) r.push(b.textContent + ' cortado'); }
    return r;
  });
  if (mal.length) { console.log(donde, mal); errores.push(donde + ': ' + mal.join(', ')); }
}
const tamanos = { movil: { width: 390, height: 844 }, pequeno: { width: 360, height: 640 }, apaisado: { width: 844, height: 390 }, escritorio: { width: 1280, height: 800 } };

// Las cuatro vistas, en todos los tamaños y en las tres versiones
if (toca('vistas')) await Promise.all(Object.entries(tamanos).map(async ([nombre, viewport]) => {
  const p = await abrir(url, viewport, nombre !== 'escritorio');
  const foto = async (n) => { await ordenado(p, `${nombre} ${n}`); await p.screenshot({ path: `${dir}/${nombre}-${n}.png` }); };
  for (const version of ['hoy', 'isla', 'peninsula']) {
    await p.evaluate(() => visor.irA('paseo'));
    if (version !== 'hoy') {
      const antes = (await p.evaluate(() => visor.estado())).camara;
      await pulsar(p, version === 'isla' ? 'Cocina abierta' : 'Península');
      const ahora = (await p.evaluate(() => visor.estado())).camara; if (version === 'peninsula') { assert.ok(Math.hypot(...ahora.p.map((v, i) => v - antes.p[i])) < 0.6); assert.equal(ahora.rumbo, antes.rumbo); }
      assert.deepEqual(await p.evaluate(() => visor.version()), { variante: 'cocina-abierta', posicion: version });
      assert.equal(new URL(p.url()).search, `?version=cocina-abierta&mesa=${version}`);
    }
    for (const modo of ['paseo', 'maqueta', 'plano', 'recorrido']) {
      await p.evaluate((m) => { visor.irA(m); if (m === 'recorrido') document.getElementById('pausa').click(); }, modo); await espera(p, 450);
      await foto(`${version}-${modo}`);
    }
  }
  await p.evaluate(() => visor.irA('plano')); await p.locator('#medir').click(); await espera(p, 300); await foto('peninsula-medir'); await p.locator('#medir').click();
  await p.locator('#cambia').click(); assert.equal(await p.locator('#contenido ul.obra').count(), 4); await espera(p, 200); await p.screenshot({ path: `${dir}/${nombre}-que-cambia.png` });
  if (nombre === 'escritorio') assert.ok(await p.evaluate(() => document.getElementById('panel').getBoundingClientRect().bottom <= document.getElementById('version').getBoundingClientRect().top), 'el cajón acaba encima de la barra'); await p.locator('#cerrar').click(); await espera(p, 100);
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
  (async () => { // el primer cambio se ve: lleva al balcón si la cocina no se veía, y desde ahí ya no mueve nada
    const camara = (p) => p.evaluate(() => visor.estado().camara), lejos = (a, b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]), cocina = { variante: 'cocina-abierta', posicion: 'isla' };
    const enlace = await abrir(url + '?version=cocina-abierta&mesa=isla', tamanos.movil), meta = await camara(enlace); await enlace.close();
    const p = await abrir(url, tamanos.movil), inicio = await camara(p); assert.ok(lejos(inicio, meta) > 1);
    await p.getByRole('button', { name: 'Cocina abierta', exact: true }).click(); await espera(p, 500); const medio = await camara(p); assert.ok(lejos(medio, inicio) > 0.05 && lejos(medio, meta) > 0.05, 'va poco a poco');
    await espera(p, 1000); await quieta(p); let c = await camara(p); assert.ok(lejos(c, meta) < 0.02); assert.ok(Math.abs(Math.cos(c.rumbo - meta.rumbo) - 1) < 1e-4);
    for (const nombre of ['Hoy', 'Cocina abierta', 'Península', 'Hoy']) { await pulsar(p, nombre); const d = await camara(p); assert.ok(lejos(c, d) < 0.6 && d.rumbo === c.rumbo, nombre + ' no mueve la mirada'); c = d; }
    const { memoria } = await p.evaluate(() => visor.estado()); console.log('memoria en móvil', JSON.stringify(memoria)); assert.ok(memoria.filter((m) => m.propia > 60e6).length <= 1, 'solo se guardan dos si la otra pesa poco');
    await p.close();
    const q = await abrir(url, tamanos.movil); await q.getByRole('button', { name: 'Cocina abierta', exact: true }).click(); await espera(q, 450); await q.touchscreen.tap(195, 330); const tocada = await camara(q); // tocar durante el giro: manda quien toca
    await espera(q, 1500); await quieta(q); assert.deepEqual(await q.evaluate(() => visor.version()), cocina); assert.ok(lejos(await camara(q), meta) > 0.05 && Math.abs((await camara(q)).rumbo - tocada.rumbo) < 0.01, 'el giro se para'); await q.close();
    const s = await abrir(url, tamanos.movil), ir = (p, R) => s.evaluate(([p, R]) => { visor.ponerCamara({ p: [...p, 1.55], R, fovVertical: 70 }); visor.irA('paseo'); }, [p, R]); // desde otra habitación salta; dentro de la cocina no se mueve
    await ir([-1.5, -4.45], [[0, 1, 0], [0, 0, -1], [-1, 0, 0]]); await s.getByRole('button', { name: 'Cocina abierta', exact: true }).click(); assert.ok(lejos(await camara(s), meta) < 0.02, 'no atraviesa paredes'); await quieta(s); await pulsar(s, 'Hoy');
    await ir([1.25, 0.9], [[1, 0, 0], [0, 0, -1], [0, 1, 0]]); const dentro = await camara(s); await pulsar(s, 'Cocina abierta'); assert.ok(lejos(await camara(s), dentro) < 0.6, 'en la cocina se queda'); await s.close();
    const r = await abrir(url, tamanos.movil); await r.emulateMedia({ reducedMotion: 'reduce' }); await r.getByRole('button', { name: 'Cocina abierta', exact: true }).click(); assert.ok(lejos(await camara(r), meta) < 0.02, 'sin animaciones, de golpe'); await quieta(r); await r.close();
  })(),
  (async () => { // si la otra versión pesara demasiado para un móvil, se suelta y se rehace al volver, con sus texturas
    const p = await abrir(url, tamanos.movil); await p.route(/visor\/index\.js/, async (r) => { const q = await r.fetch(), b = await q.text(); assert.ok(b.includes('60e6')); await r.fulfill({ response: q, body: b.replace('60e6', '1e6') }); });
    await p.reload(); await p.evaluate(() => visor.listo);
    for (const nombre of ['Cocina abierta', 'Hoy', 'Cocina abierta']) { await pulsar(p, nombre); assert.equal((await p.evaluate(() => visor.estado().memoria)).length, 1); }
    await p.screenshot({ path: `${dir}/movil-rehecha.png` }); await p.close();
  })(),
  (async () => { // la frase de la calle sale una vez por visita y nunca por cambiar de versión
    const p = await abrir(url, tamanos.movil), abierta = () => p.evaluate(() => document.getElementById('aviso').ariaExpanded === 'true' && !document.getElementById('aviso').hidden);
    assert.equal(await abierta(), true); await pulsar(p, 'Cocina abierta'); assert.equal(await abierta(), false); await pulsar(p, 'Hoy'); assert.equal(await abierta(), false);
    await p.goto(url + '?version=cocina-abierta&mesa=isla'); await p.evaluate(() => visor.listo); await espera(p, 400); assert.equal(await abierta(), false);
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
  (async () => { // cada posición de la mesa tiene sus medidas, y las apuntadas antes de separarlas no se pierden
    const p = await abrir(url, tamanos.movil), cuantas = () => p.evaluate(() => visor.estado().medidas.length), medida = { id: 'm1', a: [4.8, -1, 0], b: [4.8, 1, 0], nota: '' };
    await p.evaluate((m) => localStorage.setItem('arq:medidas:v1:la-femu:cocina-abierta', JSON.stringify({ formato: 'propuesta/1', proyecto: 'la-femu', nombre: '', medidas: [m] })), medida);
    await p.evaluate(() => visor.irA('plano'));
    for (const [nombre, n] of [['Cocina abierta', 1], ['Península', 0], ['Isla', 1], ['Hoy', 0]]) { await pulsar(p, nombre); assert.equal(await cuantas(), n, nombre); }
    await p.reload(); await p.evaluate(() => visor.listo); await pulsar(p, 'Cocina abierta'); assert.equal(await cuantas(), 1); await pulsar(p, 'Península'); assert.equal(await cuantas(), 0);
    await p.close();
  })(),
  (async () => { // un enlace con propuesta se abre como siempre, pero deja de mandar en cuanto se cambia la mesa a mano
    const q = await abrir(url, tamanos.movil), enlace = await q.evaluate(async (base) => {
      const { crearAlmacen } = await import('/src/propuestas/almacen.js');
      return crearAlmacen('la-femu').enlace({ proyecto: 'la-femu', nombre: 'Prueba', formato: 'propuesta/1', medidas: [{ id: 'm1', a: [4.8, -1, 0], b: [4.8, 1, 0], nota: '' }], vistas: [], reforma: { variante: 'cocina-abierta', posicion: 'isla' } }, base + '?version=cocina-abierta&mesa=isla');
    }, url); await q.close();
    const mira = (p) => p.evaluate(() => ({ ...visor.version(), n: visor.estado().medidas.length, panel: document.getElementById('panel').open, p: location.hash.startsWith('#p=') })), isla = { variante: 'cocina-abierta', posicion: 'isla' }, peninsula = { ...isla, posicion: 'peninsula' };
    for (const ficha of [false, true]) {
      const p = await abrir(enlace, tamanos.movil);
      await espera(p, 300); assert.deepEqual(await mira(p), { ...isla, n: 1, panel: true, p: true }, 'el enlace se abre');
      await p.locator('#cerrar').click(); await espera(p, 250); const pasos = await p.evaluate(() => history.length);
      if (ficha) { await p.evaluate(() => visor.irA('plano')); await espera(p, 300); await tocarEstancia(p, 'dormitorio2'); }
      await pulsar(p, 'Península'); await espera(p, 200); assert.deepEqual(await mira(p), { ...peninsula, n: 0, panel: false, p: false }, 'manda quien toca');
      if (!ficha) assert.equal(await p.evaluate(() => history.length), pasos, 'sin pasos nuevos');
      await p.locator('#cambia').click(); await espera(p, 200); await p.goBack(); await espera(p, 300); assert.deepEqual(await mira(p), { ...peninsula, n: 0, panel: false, p: false }, 'atrás cierra el panel');
      await pulsar(p, 'Isla'); assert.equal((await mira(p)).n, 1, 'en su versión, las medidas recibidas'); await pulsar(p, 'Península');
      await p.reload(); await p.evaluate(() => visor.listo); await espera(p, 300); assert.deepEqual(await mira(p), { ...peninsula, n: 0, panel: false, p: false }, 'al recargar sigue lo elegido');
      await p.close();
    }
  })(),
  (async () => { // con los muebles quitados, tocar una posición enseña la mesa, aunque sea la que ya estaba
    const p = await abrir(url + '?version=cocina-abierta&mesa=isla', tamanos.movil);
    for (const modo of ['paseo', 'maqueta', 'plano']) for (const nombre of ['Isla', 'Península', 'Península', 'Isla']) {
      await p.evaluate((m) => visor.irA(m), modo); await p.locator('#muebles').click(); await quieta(p); assert.equal(await p.evaluate(() => visor.estado().muebles), false);
      const antes = modo === 'plano' ? null : await p.locator('#vista').screenshot(); await pulsar(p, nombre);
      assert.equal(await p.evaluate(() => visor.estado().muebles), true, modo + ' ' + nombre); assert.equal(await p.locator('#muebles').getAttribute('aria-pressed'), 'true');
      if (modo === 'plano') assert.ok(await p.evaluate(() => document.querySelector('#plano2d .pl-capa-muebles').style.display !== 'none')); else assert.ok(!antes.equals(await p.locator('#vista').screenshot()), modo + ': se ve la mesa');
    }
    await p.close();
  })(),
  (async () => { // «Qué cambia» cuenta también la posición elegida, y cambia con ella aunque el panel esté abierto
    const p = await abrir(url + '?version=cocina-abierta&mesa=isla', tamanos.movil), dice = () => p.locator('#contenido .posicion').innerText();
    await p.locator('#cambia').click(); const isla = await dice(); await p.evaluate(() => visor.elegirVersion({ variante: 'cocina-abierta', posicion: 'peninsula' })); const peninsula = await dice();
    assert.ok(isla.startsWith('Isla.') && peninsula.startsWith('Península.')); assert.equal(await p.locator('#contenido ul.obra').count(), 4); await p.close();
  })(),
  ...[[667, 375], [640, 360], [844, 390]].map(async ([width, height]) => { // en apaisado la ficha de una estancia se lee entera, sin desplazarla
    const p = await abrir(url + '?version=cocina-abierta&mesa=peninsula', { width, height }); await p.evaluate(() => visor.irA('plano')); await espera(p, 300);
    for (const id of ['cocina', 'estar']) {
      await tocarEstancia(p, id);
      const mal = await p.evaluate(() => { const f = document.querySelector('.pl-ficha'), v = f.getBoundingClientRect(), b = f.querySelector('.pl-ficha-acciones').getBoundingClientRect(); return [...f.querySelectorAll('.pl-ficha-titulo,.pl-ficha-dato,.pl-etiqueta-fuente,.pl-ficha-fiab span')].filter((e) => e.checkVisibility()).filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > v.bottom || r.top < v.top || (r.right > b.left && r.left < b.right && r.bottom > b.top && r.top < b.bottom); }).map((e) => e.textContent); });
      assert.deepEqual(mal, [], `${width} ${id}`); await p.locator('.pl-ficha-cerrar').click(); await espera(p, 200);
    }
    await p.close();
  }),
  (async () => { // sin variantes no hay mandos
    const p = await abrir(raiz + 'nelson-mandela/?version=cocina-abierta', tamanos.movil);
    assert.equal(await p.locator('#version').isVisible(), false); await p.screenshot({ path: `${dir}/nelson-mandela.png` }); await p.close();
  })(),
]);
// A lo bruto: muchos cambios seguidos, a mitad de un giro, con atrás, adelante y recargas. Nunca se queda a medias ni protesta.
if (toca('bruto')) await Promise.all([tamanos.movil, tamanos.escritorio].map(async (viewport, k) => {
  const p = await abrir(url, viewport, !k), boton = (nombre) => p.getByRole('button', { name: nombre, exact: true }), dice = (x) => { if (['error', 'warning'].includes(x.type()) && !/GPU stall|GL Driver/.test(x.text())) errores.push(x.text()); }; p.on('console', dice);
  const posada = async (variante, posicion, donde) => { // la dirección, los mandos, la escena y la luz dicen lo mismo
    await espera(p, 900); await quieta(p); const q = new URL(p.url()).searchParams;
    assert.deepEqual(await p.evaluate(() => visor.version()), variante ? { variante, posicion } : {}, donde); assert.equal(q.get('version'), variante ?? null); assert.equal(q.get('mesa'), posicion ?? null);
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#version [aria-pressed=true]')].filter((b) => b.checkVisibility()).map((b) => b.getAttribute('aria-label') ?? b.textContent)), variante ? ['Cocina abierta', posicion === 'isla' ? 'Isla' : 'Península'] : ['Hoy'], donde);
    const { escena } = await p.evaluate(() => visor.estado()); assert.deepEqual(escena, { ...(variante && { variante, posicion, luz: posicion }), moviendo: false }, donde);
  }, abierta = 'cocina-abierta';
  await boton('Cocina abierta').click(); await espera(p, 400); await boton('Península').click(); // a mitad del giro: sigue hasta la cocina y la mesa ya está en su sitio
  await posada(abierta, 'peninsula', 'mesa a mitad del giro'); const c = (await p.evaluate(() => visor.estado())).camara.p; assert.ok(Math.hypot(c[0] - 6.5, c[1] - 0.4) < 0.05, 'el giro llega: ' + c);
  await boton('Hoy').click(); await posada(undefined, undefined, 'hoy'); await boton('Cocina abierta').click(); await posada(abierta, 'peninsula', 'se acuerda de la mesa');
  await boton('Hoy').click(); await espera(p, 60); await boton('Cocina abierta').click(); await espera(p, 60); await boton('Isla').click(); await posada(abierta, 'isla', 'mesa a mitad del cambio');
  for (let i = 0; i < 10; i++) { await boton(i % 2 ? 'Cocina abierta' : 'Hoy').click(); await espera(p, 40 * (i % 4)); } await posada(abierta, 'isla', 'diez de versión');
  for (let i = 0; i < 11; i++) { await boton(i % 2 ? 'Isla' : 'Península').click(); await espera(p, 70 * (i % 5)); } await posada(abierta, 'peninsula', 'once de mesa');
  await p.evaluate(() => visor.irA('recorrido')); await boton('Isla').click(); await espera(p, 200); await boton('Hoy').click(); await boton('Cocina abierta').click(); await posada(abierta, 'isla', 'en el recorrido'); await p.evaluate(() => visor.irA('paseo'));
  await p.locator('#cambia').click(); await espera(p, 150); await p.goBack(); await boton('Península').click(); await p.goForward(); await espera(p, 200); assert.ok(await p.locator('#panel').isVisible()); await p.goBack(); await posada(abierta, 'peninsula', 'atrás y adelante');
  await boton('Hoy').click(); await boton('Cocina abierta').click(); await p.reload(); await p.evaluate(() => visor.listo); await posada(abierta, 'peninsula', 'recargar a mitad');
  await boton('Isla').click(); await p.reload(); await p.evaluate(() => visor.listo); await posada(abierta, 'isla', 'recargar moviendo la mesa');
  p.off('console', dice); await p.route(/peninsula\//, (r) => r.abort()); await p.reload(); await p.evaluate(() => visor.listo); await boton('Península').click(); await espera(p, 1500); // sin red: la mesa se mueve y la luz se queda
  assert.deepEqual((await p.evaluate(() => visor.estado())).escena, { variante: abierta, posicion: 'peninsula', luz: 'isla', moviendo: false });
  await p.unroute(/peninsula\//); await boton('Isla').click(); await espera(p, 800); await boton('Península').click(); await posada(abierta, 'peninsula', 'vuelve la red');
  await p.close();
}));
await browser.close(); await server.close();
if (errores.length) { console.log(errores.length + ' fallos'); process.exit(1); }
console.log('Versiones OK'); process.exit(0);
