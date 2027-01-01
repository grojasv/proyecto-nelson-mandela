// scripts/turno.sh node tests/plano-navegador.mjs
// Comprueba en Chromium real:
// - Toques reales táctiles en 360×640 sobre las dos jambas de la puerta del dormitorio 3 (con y sin zoom) → 0,82 m
// - Mira apartada al mantener pulsado/arrastrar (visible y sin salto brusco)
// - Escala gráfica exacta en todos los niveles de zoom
// - Conservación del encuadre/zoom al pulsar Medir
// - Rótulos cortos en móvil sin m² hasta acercar o tocar, dentro de cada habitación
// - Vista apaisada 640×360 con y sin Medir (y 360×640, 390×844, 1280×800)
// - La ficha no tapa la estancia tocada y las cotas no se pisan al acercar (La Femu)
// - Al medir: mismo encuadre, mandos en el borde, sin puntos en el vacío ni «Vertical», rótulos pegados a su línea (La Femu)
// - Portada en 360×640 con «Abrir» visible sin desplazarse
import assert from 'node:assert/strict';
import indice from '../proyectos/indice.json' with { type: 'json' };
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

await mkdir('capturas', { recursive: true });
// El 3D lo prueba visor-navegador.mjs: aquí una escena vacía evita descargarlo y pintarlo en cada página.
const sinEscena = {
  name: 'sin-escena', enforce: 'pre',
  load: (id) => id.split('?')[0].endsWith('/src/escena/index.js') ? `
    import { Group } from 'three';
    const nada = () => {};
    export const crearEscena = async () => ({ raiz: new Group(), medibles: [], ponerMuebles: nada, prevenir: nada, verTechos: nada, modo: nada, actualizar: nada, paraExportar: () => new Group(), destruir: nada });` : null,
};
const server = await createServer({ plugins: [sinEscena], server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' });
let browser;

try {
  await server.listen();
  const baseUrl = server.resolvedUrls.local[0];
  browser = await chromium.launch({ channel: 'chrome', headless: true });

  // 1. Portada en 360×640 (botón «Abrir» visible sin desplazarse) y en 1280×800
  for (const [nombre, viewport, movil] of [
    ['movil-360x640', { width: 360, height: 640 }, true],
    ['escritorio-1280x800', { width: 1280, height: 800 }, false],
  ]) {
    const page = await browser.newPage({ viewport, isMobile: movil, hasTouch: movil, deviceScaleFactor: movil ? 2 : 1 });
    const errores = [];
    page.on('pageerror', (e) => errores.push(e.message));
    await page.goto(baseUrl);
    await page.waitForSelector('.pt-enlace');
    assert.equal(await page.locator('.pt-proyecto').count(), indice.length);
    for (const { id } of indice) assert.equal(await page.locator(`.pt-lamina[href="./${id}/"] svg .pl-capa-muros`).count(), 1);
    const txt = await page.locator('.pt-pagina').innerText();
    assert.equal(txt.includes('Archivo de proyectos'), false, 'sin jerga de estudio');
    const boxAbrir = await page.locator('.pt-enlace').first().boundingBox();
    assert.ok(boxAbrir, 'botón Abrir presente');
    assert.ok(boxAbrir.y >= 0 && boxAbrir.y + boxAbrir.height <= viewport.height,
      `Abrir fuera de pantalla en ${nombre}: y=${boxAbrir.y}, bottom=${boxAbrir.y + boxAbrir.height}, h=${viewport.height}`);
    await page.screenshot({ scale: 'css', path: `capturas/portada-${nombre}.png` });
    assert.deepEqual(errores, []);
    await page.close();
  }
  console.log('Portada OK');

  // Helper para proyectar coordenadas de mundo (metros) a píxeles de pantalla dentro del plano del visor
  const mundoAPx = (page, x, y) => page.evaluate(([mx, my]) => {
    const svg = document.querySelector('.pl-svg');
    const q = new DOMPoint(mx * 100, my * 100).matrixTransform(svg.getScreenCTM());
    return [q.x, q.y];
  }, [x, y]);

  const comprobarEscalaExacta = async (page, contexto) => {
    const info = await page.evaluate(() => {
      const m0 = document.querySelector('.pl-escala-m0')?.textContent?.trim();
      const mm = document.querySelector('.pl-escala-mm')?.textContent?.trim();
      const mf = document.querySelector('.pl-escala-mf')?.textContent?.trim();
      return { m0, mm, mf };
    });
    assert.equal(info.m0, '0', `${contexto}: marca 0`);
    const fin = parseFloat(info.mf.replace(' m', '').replace(',', '.'));
    const mitad = parseFloat(info.mm.replace(',', '.'));
    assert.ok(Math.abs(mitad - fin / 2) < 1e-6, `${contexto}: escala inexacta ${info.m0} · ${info.mm} · ${info.mf}`);
  };

  const comprobarRotulosDentro = async (page, contexto) => {
    const fallo = await page.evaluate(() => {
      const svg = document.querySelector('.pl-svg');
      const problemas = [];
      for (const et of svg.querySelectorAll('.pl-etiqueta')) {
        if (getComputedStyle(et).display === 'none') continue;
        const id = et.getAttribute('data-espacio');
        const pol = svg.querySelector(`.pl-espacio[data-espacio="${id}"]`);
        if (!pol) continue;
        const rEt = et.getBoundingClientRect();
        const rPol = pol.getBoundingClientRect();
        const tol = 3;
        if (rEt.left < rPol.left - tol || rEt.right > rPol.right + tol || rEt.top < rPol.top - tol || rEt.bottom > rPol.bottom + tol) {
          problemas.push({
            id,
            texto: et.textContent,
            et: [Math.round(rEt.left), Math.round(rEt.top), Math.round(rEt.right), Math.round(rEt.bottom)],
            pol: [Math.round(rPol.left), Math.round(rPol.top), Math.round(rPol.right), Math.round(rPol.bottom)],
          });
        }
      }
      return problemas;
    });
    assert.deepEqual(fallo, [], `${contexto}: rótulos fuera de su habitación`);
  };

  // Los planos de los demás proyectos también se comprueban sin depender de la descarga 3D.
  for (const { id } of indice.filter(p => p.id !== 'nelson-mandela')) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const errores = [];
    page.on('pageerror', e => errores.push(e.message));
    await page.goto(`${baseUrl}herramientas/plano.html?proyecto=${encodeURIComponent(id)}`);
    await page.waitForSelector('.pl-muro');
    await page.locator('#btn-muebles').tap();
    for (const [width, height] of [[390, 844], [844, 390], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(300);
      await comprobarEscalaExacta(page, id);
      await comprobarRotulosDentro(page, id);
      await page.screenshot({ scale: 'css', path: `capturas/plano-${id}-${width}x${height}.png` });
    }

    // La ficha deja a la vista la estancia tocada, y al acercar salen las cotas sin pisarse.
    for (const [width, height] of [[390, 844], [844, 390]]) {
      await page.setViewportSize({ width, height });
      for (const e of ['galeria', 'estar', 'dormitorio1']) {
        await page.locator('.pl-controles button:last-child').tap();
        await page.locator(`.pl-etiqueta[data-espacio="${e}"]`).tap({ force: true }); // el toque lo recibe el suelo de debajo
        const [ficha, sala] = await page.evaluate((id) => ['.pl-ficha', `.pl-espacio[data-espacio="${id}"]`].map((q) => {
          const r = document.querySelector(q).getBoundingClientRect();
          return [r.left, r.top, r.right, r.bottom];
        }), e);
        const tapado = Math.max(0, Math.min(ficha[2], sala[2]) - Math.max(ficha[0], sala[0])) * Math.max(0, Math.min(ficha[3], sala[3]) - Math.max(ficha[1], sala[1]));
        assert.equal(tapado, 0, `${id} ${width}x${height}: la ficha tapa ${e}`);
        // El color de la estancia tocada se ve: nada opaco (ni su losa) va por encima del suelo.
        const encima = await page.evaluate((id) => {
          const suelo = document.querySelector(`.pl-espacio--activo[data-espacio="${id}"]`);
          return !suelo || [...document.querySelectorAll('.pl-losa')].some((l) => suelo.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING);
        }, e);
        assert.equal(encima, false, `${id}: ${e} no se colorea al tocarla`);
        await page.locator('.pl-ficha-cerrar').tap();
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const centro = await page.locator('.pl-svg').boundingBox();
    await page.mouse.move(centro.x + centro.width * 0.6, centro.y + centro.height * 0.45);
    for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(50); }
    const textos = await page.evaluate(() => [...document.querySelectorAll('.pl-cota-texto-g, .pl-etiqueta')].map((e) => {
      const r = e.getBoundingClientRect();
      return [r.left, r.top, r.right, r.bottom, e.textContent];
    }).filter((r) => r[2] > r[0]));
    assert.ok(textos.filter((c) => /^\d,\d\d$/.test(c[4])).length >= 8, `${id}: faltan cotas al acercar`);
    textos.forEach((a, i) => { for (const b of textos.slice(i + 1)) assert.ok(a[2] <= b[0] + 1 || b[2] <= a[0] + 1 || a[3] <= b[1] + 1 || b[3] <= a[1] + 1, `${id}: se pisan ${a[4]} y ${b[4]}`); });
    await page.screenshot({ scale: 'css', path: `capturas/plano-${id}-ampliado.png` });
    assert.deepEqual(errores, []);
    await page.close();
    console.log(`${id}: rótulos, ficha y cotas OK`);
  }

  // 2. Móvil 360×640: toques reales en jambas puerta dormitorio 3 (sin zoom y con zoom), zoom al pulsar Medir, rótulos cortos, escala gráfica
  {
    const page = await browser.newPage({
      viewport: { width: 360, height: 640 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    const errores = [];
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    page.on('pageerror', (e) => errores.push(e.message));

    await page.goto(`${baseUrl}nelson-mandela/`);
    await page.evaluate(() => window.visor.listo);
    await page.locator('#entendido').tap().catch(() => {});
    await page.locator('#plano').tap();
    await page.waitForTimeout(350);

    // Verificar rótulos cortos sin m² a escala general en 360×640 y todos dentro de su habitación
    const etInfo = await page.evaluate(() => {
      const svg = document.querySelector('.pl-svg');
      const visibles = [...svg.querySelectorAll('.pl-etiqueta')].filter((e) => getComputedStyle(e).display !== 'none');
      return {
        n: visibles.length,
        textos: visibles.map((e) => e.textContent),
        conM2: visibles.filter((e) => e.textContent.includes('m²')).length,
      };
    });
    assert.equal(etInfo.n, 10, `esperados 10 rótulos visibles en 360×640, hay ${etInfo.n}`);
    assert.equal(etInfo.conM2, 0, 'en móvil a escala general no debe mostrar m²');
    for (const corto of ['Salón', 'Dorm. 2', 'Dorm. 3', 'Principal', 'Distrib.', 'Entrada', 'Baño 1', 'Baño 2', 'Cocina', 'Terraza']) {
      assert.ok(etInfo.textos.includes(corto), `falta rótulo corto "${corto}" en ${JSON.stringify(etInfo.textos)}`);
    }
    await comprobarRotulosDentro(page, '360x640 sin medir');
    await comprobarEscalaExacta(page, '360x640 sin medir');
    await page.screenshot({ scale: 'css', path: 'capturas/plano-360x640-normal.png' });

    // Tocar Salón revela m² en su rótulo y abre ficha
    await page.touchscreen.tap(...await mundoAPx(page, 1.4, 2.5));
    await page.waitForTimeout(200);
    assert.ok(await page.locator('#plano2d .pl-ficha').isVisible(), 'ficha visible al tocar estancia');
    const salonConM2 = await page.evaluate(() =>
      document.querySelector('#plano2d .pl-etiqueta[data-espacio="estar"]')?.textContent?.includes('m²'));
    assert.equal(salonConM2, true, 'tocar estancia enseña m² en su rótulo');
    await page.locator('#plano2d .pl-ficha-cerrar').tap();
    await page.waitForTimeout(150);

    // Activar Medir y medir puerta del dormitorio 3 con toques reales SIN zoom → 0,82 m
    await page.locator('#medir').tap();
    await page.waitForTimeout(300);
    await comprobarEscalaExacta(page, '360x640 midiendo sin zoom');
    await comprobarRotulosDentro(page, '360x640 midiendo sin zoom');
    await page.screenshot({ scale: 'css', path: 'capturas/plano-360x640-medir.png' });

    // Puerta dormitorio 3: caja [4.526, 5.113, 5.347, 5.19] -> ancho exacto 0,821 m = 0,82 m
    const [j1x, j1y] = await mundoAPx(page, 4.526, 5.15);
    const [j2x, j2y] = await mundoAPx(page, 5.347, 5.15);
    await page.touchscreen.tap(j1x, j1y);
    await page.waitForTimeout(120);
    await page.touchscreen.tap(j2x, j2y);
    await page.waitForTimeout(200);

    const medSinZoom = await page.evaluate(() => {
      const m = visor.estado().medidas.at(-1);
      return m ? { res: visor.medir(m.a, m.b), etiq: document.querySelector('#plano2d .pl-medida-etiqueta-dist')?.textContent } : null;
    });
    assert.ok(medSinZoom, 'debe registrar la medida sin zoom');
    assert.ok(Math.abs(medSinZoom.res.metros - 0.82) < 0.01, `sin zoom esperaba ~0,82 m, dio ${medSinZoom.res.metros}`);
    assert.equal(medSinZoom.etiq, '0,82 m', `etiqueta sin zoom esperaba 0,82 m, dio ${medSinZoom.etiq}`);
    await page.screenshot({ scale: 'css', path: 'capturas/plano-360x640-medir-puerta.png' });

    // Salir de Medir, hacer ZOOM (pellizco real con CDP sobre la puerta del dormitorio 3),
    // pulsar Medir y comprobar que CONSERVA el zoom/encuadre, y volver a medir la puerta con toques reales → 0,82 m
    await page.locator('#medir').tap();
    await page.waitForTimeout(250);

    const cdp = await page.context().newCDPSession(page);
    const [cxP, cyP] = await mundoAPx(page, 4.94, 5.15);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ id: 1, x: cxP - 25, y: cyP }, { id: 2, x: cxP + 25, y: cyP }],
    });
    await page.waitForTimeout(40);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ id: 1, x: cxP - 95, y: cyP }, { id: 2, x: cxP + 95, y: cyP }],
    });
    await page.waitForTimeout(40);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(250);

    const vbAntesMedir = await page.evaluate(() =>
      document.querySelector('#plano2d svg').getAttribute('viewBox').split(' ').map(Number));
    assert.ok(vbAntesMedir[2] < 500, `el pellizco debe haber acercado el plano (viewBox w=${vbAntesMedir[2]})`);
    await comprobarEscalaExacta(page, '360x640 con zoom');

    // Pulsar Medir CON zoom activo → debe conservar la escala (NO volver al piso entero)
    await page.locator('#medir').tap();
    await page.waitForTimeout(300);
    const vbTrasMedir = await page.evaluate(() =>
      document.querySelector('#plano2d svg').getAttribute('viewBox').split(' ').map(Number));
    assert.ok(Math.abs(vbTrasMedir[2] - vbAntesMedir[2]) / vbAntesMedir[2] < 0.08,
      `pulsar Medir borró el zoom: antes w=${vbAntesMedir[2]}, después w=${vbTrasMedir[2]}`);

    // Toques reales sobre las dos jambas CON zoom → 0,82 m
    const [z1x, z1y] = await mundoAPx(page, 4.526, 5.15);
    const [z2x, z2y] = await mundoAPx(page, 5.347, 5.15);
    await page.touchscreen.tap(z1x, z1y);
    await page.waitForTimeout(120);
    await page.touchscreen.tap(z2x, z2y);
    await page.waitForTimeout(200);

    const medConZoom = await page.evaluate(() => {
      const lista = visor.estado().medidas;
      const m = lista.at(-1);
      const etiqs = [...document.querySelectorAll('#plano2d .pl-medida-etiqueta-dist')].map((e) => e.textContent);
      return m ? { n: lista.length, res: visor.medir(m.a, m.b), etiq: etiqs.at(-1) } : null;
    });
    assert.equal(medConZoom.n, 2, 'debe haber 2 medidas registradas');
    assert.ok(Math.abs(medConZoom.res.metros - 0.82) < 0.01, `con zoom esperaba ~0,82 m, dio ${medConZoom.res.metros}`);
    assert.equal(medConZoom.etiq, '0,82 m', `etiqueta con zoom esperaba 0,82 m, dio ${medConZoom.etiq}`);

    // Mantener pulsado en táctil activa la mira apartada con cruz visible y tallo
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ id: 3, x: 180, y: 310 }],
    });
    await page.waitForTimeout(430);
    const miraInfo = await page.evaluate(() => {
      const svg = document.querySelector('.pl-svg');
      const rSvg = svg.getBoundingClientRect();
      const cruz = svg.querySelector('.pl-mira-cruz');
      const tallo = svg.querySelector('.pl-mira-tallo');
      if (!cruz) return { visible: false };
      const rc = cruz.getBoundingClientRect();
      return {
        visible: true,
        tieneTallo: Boolean(tallo),
        dentroSvg: rc.top >= rSvg.top && rc.bottom <= rSvg.bottom && rc.left >= rSvg.left && rc.right <= rSvg.right,
        anchoPx: rc.width,
      };
    });
    assert.equal(miraInfo.visible, true, 'mantener pulsado debe mostrar la cruz de mira');
    assert.equal(miraInfo.tieneTallo, true, 'la mira apartada debe unir dedo y cruz con tallo');
    assert.equal(miraInfo.dentroSvg, true, 'la cruz de mira debe quedar a la vista dentro del SVG');
    assert.ok(miraInfo.anchoPx >= 18, `la cruz debe ser bien visible (${miraInfo.anchoPx}px)`);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await page.waitForTimeout(150);

    // Comprobar botón ⤢ restablece el piso entero
    await page.locator('#plano2d .pl-controles button:last-child').tap();
    await page.waitForTimeout(200);
    const vbReset = await page.evaluate(() =>
      document.querySelector('#plano2d svg').getAttribute('viewBox').split(' ').map(Number));
    assert.ok(vbReset[2] > 1000, `⤢ debe volver al piso entero (w=${vbReset[2]})`);

    assert.deepEqual(errores, []);
    await page.close();
  }
  console.log('360x640 toques reales (0,82 m con/sin zoom), mira y conservación de zoom OK');

  // 2b. Dos medidas que coinciden en planta: los rótulos no se pisan ni se cortan
  for (const viewport of [{ width: 360, height: 640 }, { width: 640, height: 360 }, { width: 1280, height: 800 }]) {
    const page = await browser.newPage({ viewport });
    await page.goto(`${baseUrl}nelson-mandela/`); await page.evaluate(() => visor.listo);
    await page.click('#plano');
    await page.evaluate(async () => {
      const { crearAlmacen } = await import('/src/propuestas/index.js');
      const medidas = [[[0, 0.2, 0], [2.4, 0.3, 0]], [[0.3, 0.2, 0], [0.3, 0.2, 2.6]], [[0, 0.3, 0], [2.4, 0.2, 0]]].map(([a, b], i) => ({ id: 'm' + i, a, b, nota: '' }));
      const almacen = crearAlmacen('nelson-mandela'), p = almacen.guardar({ nombre: 'Solape', notas: '', medidas, vistas: [] });
      location.href = almacen.enlace(p, location.href.split('#')[0]);
    });
    await page.waitForFunction(() => document.querySelectorAll('#plano2d .pl-medida-etiqueta').length === 3);
    await page.evaluate(() => { document.querySelector('#panel').close(); document.querySelector('#plano').click(); });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `capturas/plano-solape-${viewport.width}.png` });
    const { cajas, marco } = await page.evaluate(() => {
      const c = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
      return { cajas: [...document.querySelectorAll('#plano2d .pl-medida-etiqueta-caja')].map(c), marco: c(document.querySelector('#plano2d svg')) };
    });
    cajas.forEach((a, i) => {
      assert.ok(a[0] >= marco[0] && a[1] >= marco[1] && a[2] <= marco[2] && a[3] <= marco[3], `rótulo ${i} cortado a ${viewport.width}: ${a} en ${marco}`);
      for (const b of cajas.slice(i + 1)) assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], `rótulos pisados a ${viewport.width}: ${a} / ${b}`);
    });
    await page.close();
  }
  console.log('Rótulos de medidas separados y enteros OK');

  // 2c. La Femu: la ficha, la píldora y la herramienta de medir en el plano
  for (const [width, height] of [[667, 375], [1280, 800]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(8000);
    await page.goto(`${baseUrl}la-femu/`); await page.evaluate(() => visor.listo);
    const pildora = () => page.locator('#lugar span').innerText();
    const tocar = async (x, y) => page.mouse.click(...await mundoAPx(page, x, y));
    const medidas = () => page.evaluate(() => visor.estado().medidas.length);
    await page.click('#plano'); await tocar(5.4, -3);
    assert.equal(await pildora(), 'Dormitorio 2');
    const [boton, ficha] = await page.evaluate(() => ['.pl-ficha .pl-btn--acento', '.pl-ficha'].map((q) => document.querySelector(q).getBoundingClientRect().bottom));
    assert.ok(boton <= ficha, `${width}: «Entrar aquí» queda cortado`);
    await page.click('#maqueta'); await page.click('#lugar'); await page.click('#contenido [data-espacio="cocina"]');
    await page.click('#medir'); await page.selectOption('#direccion', 'vertical'); await page.click('#medir');
    await page.click('#plano');
    await page.waitForFunction(() => document.querySelector('#lugar span').textContent === 'Plano 2D');
    await page.click('.pl-controles button:last-child');
    const encuadre = () => page.evaluate(() => [document.querySelector('.pl-capa-muros'), document.querySelector('.pl-controles')].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width].map(Math.round); }));
    const antes = await encuadre();
    await page.click('#medir'); await page.waitForTimeout(200);
    assert.deepEqual(await encuadre(), antes, `${width}: medir mueve el plano o sus mandos`);
    assert.equal(await page.inputValue('#direccion'), 'libre');
    await tocar(-3, 1); await tocar(1, 2.9); await tocar(-3, 2);
    assert.equal(await medidas(), 0, 'se ha medido en el vacío');
    await page.click('#maqueta');
    await page.waitForFunction(() => document.querySelector('#direccion').value === 'vertical'); // en 3D vuelve lo elegido
    await page.click('#plano'); await page.click('#medir');
    await page.selectOption('#direccion', 'ancho');
    await tocar(4, 2.9); await tocar(4, -3);
    assert.equal(await medidas(), 2);
    await page.click('#medir'); await page.waitForTimeout(200);
    const rotulos = await page.evaluate(() => [...document.querySelectorAll('.pl-medida')].map((m) => {
      const [l, r] = ['.pl-medida-linea', '.pl-medida-etiqueta-caja'].map((q) => m.querySelector(q).getBoundingClientRect());
      return { hueco: Math.max(0, l.top - r.bottom, r.top - l.bottom), alto: r.height, meta: !!m.querySelector('.pl-medida-etiqueta-meta') };
    }));
    for (const r of rotulos) assert.ok(r.hueco < 8 && r.alto < 22 && !r.meta, `${width}: rótulo lejos o grande ${JSON.stringify(r)}`);
    await page.close();
  }
  console.log('La Femu: ficha, píldora y medir en el plano OK');

  // 3. Capturas y comprobaciones en 390×844, 640×360 y 1280×800, con y sin Medir
  const escenarios = [
    { nombre: '390x844', viewport: { width: 390, height: 844 }, movil: true },
    { nombre: '640x360', viewport: { width: 640, height: 360 }, movil: true },
    { nombre: '1280x800', viewport: { width: 1280, height: 800 }, movil: false },
  ];

  for (const esc of escenarios) {
    const page = await browser.newPage({
      viewport: esc.viewport,
      isMobile: esc.movil,
      hasTouch: esc.movil,
      deviceScaleFactor: esc.movil ? 2 : 1,
    });
    const errores = [];
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    page.on('pageerror', (e) => errores.push(e.message));

    await page.goto(`${baseUrl}nelson-mandela/`);
    await page.evaluate(() => window.visor.listo);
    const pulsar = (sel) => page.locator(sel)[esc.movil ? 'tap' : 'click']({ timeout: 4000 });
    await pulsar('#entendido').catch(() => {});
    await pulsar('#plano');
    await page.waitForTimeout(350);

    await comprobarEscalaExacta(page, `${esc.nombre} sin medir`);
    await comprobarRotulosDentro(page, `${esc.nombre} sin medir`);
    await page.screenshot({ scale: 'css', path: `capturas/plano-${esc.nombre}-normal.png` });

    await pulsar('#medir');
    await page.waitForTimeout(350);

    await comprobarEscalaExacta(page, `${esc.nombre} con medir`);
    await comprobarRotulosDentro(page, `${esc.nombre} con medir`);

    // En 640×360 con Medir, el plano debe aprovechar el espacio (no quedar diminuto)
    if (esc.nombre === '640x360') {
      const tamPlano = await page.evaluate(() => {
        const muros = document.querySelector('#plano2d .pl-capa-muros').getBoundingClientRect();
        return { w: Math.round(muros.width), h: Math.round(muros.height) };
      });
      assert.ok(tamPlano.w >= 145 && tamPlano.h >= 130,
        `en 640×360 con Medir el plano quedó demasiado pequeño: ${tamPlano.w}×${tamPlano.h}px`);
      console.log(`640x360 con Medir: plano ocupa ${tamPlano.w}×${tamPlano.h} px`);
    }

    await page.screenshot({ scale: 'css', path: `capturas/plano-${esc.nombre}-medir.png` });
    assert.deepEqual(errores, []);
    await page.close();
  }
  console.log('Escenarios 390x844, 640x360, 1280x800 OK');
} finally {
  await browser?.close();
  await server.close();
}
