import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { crearPiso, areaCaja, areaPoligono, dentroPoligono, cmMargen } from '../src/nucleo/piso.js';
const datos = JSON.parse(fs.readFileSync(new URL('../proyectos/nelson-mandela/piso.json', import.meta.url)));
const piso = crearPiso(datos);

test('las superficies cuadran con la tabla del promotor', () => {
  const s = piso.superficies();
  for (const f of s.filas) assert.ok(Math.abs(f.diferencia) / f.m2 < 0.05, `${f.nombre}: ${f.modelo.toFixed(2)} frente a ${f.m2}`);
  for (const f of s.filas) if (Math.abs(f.diferencia) > 0.1) assert.ok(f.nota, `${f.nombre}: diferencia sin explicar`);
  assert.ok(Math.abs(s.totalInterior - s.totalTabla) < 0.3, String(s.totalInterior));
});

test('muros, huecos y estancias encajan sin solaparse', () => {
  const inter = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  datos.muros.forEach((a, i) => datos.muros.slice(0, i).forEach((b) => assert.ok(inter(a.caja, b.caja) < 1e-4, `${a.id} / ${b.id}`)));
  for (const h of datos.huecos) assert.ok(Math.abs(inter(h.caja, piso.muro.get(h.muro).caja) - areaCaja(h.caja)) < 1e-3, h.id);
  for (const h of datos.huecos) for (const e of h.une) assert.ok(e === null || piso.espacio.has(e), h.id);
  const v = piso.solidos.reduce((a, s) => a + areaCaja(s.caja) * (s.z[1] - s.z[0]), 0);
  const esperado = datos.muros.reduce((a, m) => a + areaCaja(m.caja) * (m.z[1] - m.z[0]), 0) - datos.huecos.reduce((a, h) => a + areaCaja(h.caja) * (h.z[1] - h.z[0]), 0);
  assert.ok(Math.abs(v - esperado) < 1e-2, `${v} ${esperado}`);
});

test('todo lo medible dice de dónde sale', () => {
  for (const l of [datos.muros, datos.huecos, datos.equipamiento, datos.instalaciones]) for (const o of l) assert.ok(datos.fuentes[o.fuente], o.id);
  const ids = [datos.espacios, datos.muros, datos.huecos, datos.equipamiento, datos.instalaciones, datos.muebles].flat().map((o) => o.id);
  assert.equal(new Set(ids).size, ids.length, 'identificadores repetidos');
  const m = piso.medir([0, 2, 0], [2.856, 2, 0]);
  assert.ok(Math.abs(m.metros - 2.856) < 1e-9 && m.margen > 0.02);
});

for (const muebles of [false, true]) test(`se llega andando a todas las estancias ${muebles ? 'con' : 'sin'} muebles`, () => {
  const obs = piso.obstaculos({ muebles }), r = 0.2, p = 0.05;
  const libre = (x, y) => obs.every(({ caja: [x0, y0, x1, y1] }) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)) >= r);
  const ini = datos.recorrido[0].en, vis = new Set(), cola = [[Math.round(ini[0] / p), Math.round(ini[1] / p)]], llega = new Set();
  while (cola.length) {
    const [i, j] = cola.pop(), k = i + ',' + j, x = i * p, y = j * p;
    if (vis.has(k) || x < -0.5 || x > 11 || y < -2.2 || y > 8.5 || !libre(x, y)) continue;
    vis.add(k);
    const e = datos.espacios.find((q) => dentroPoligono(q.poligono, x, y));
    if (e) llega.add(e.id);
    cola.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  for (const e of datos.espacios) if (e.id !== 'armario') assert.ok(llega.has(e.id), 'no se llega a ' + e.id);
  for (const s of datos.recorrido) assert.ok(libre(...s.en), `parada del recorrido tapada: ${s.espacio} ${s.en}`);
});

test('al andar no se atraviesan paredes', () => {
  const obs = piso.obstaculos();
  let p = [1.5, 3], g = 7;
  const azar = () => (g = (g * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 20000; i++) {
    const a = azar() * 6.283;
    p = piso.mover(p, [p[0] + Math.cos(a) * 0.5, p[1] + Math.sin(a) * 0.5], 0.2, obs);
    assert.ok(piso.espacioEn(...p), `fuera del piso en ${p}`);
  }
});

test('el margen se rotula siempre igual y nunca a la baja', () => {
  assert.deepEqual([0.03, 0.04, 0.07, 0.0424, 0.05].map(cmMargen), [3, 4, 7, 5, 5]);
});

test('la altura de un techo lleva el mismo margen al medirla que en la ficha', () => {
  for (const id of ['estar', 'cocina', 'bano1']) {
    const e = datos.espacios.find((q) => q.id === id), xs = e.poligono.map((p) => p[0]), ys = e.poligono.map((p) => p[1]);
    for (const [x, y] of [e.poligono[0], [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]]) {
      const m = piso.medir([x, y, 0], [x, y, e.techo.z]);
      assert.equal(cmMargen(m.margen), cmMargen(e.techo.margen), id);
      assert.equal(m.fuente, e.techo.fuente, id);
    }
  }
});
