// La versión reformada: datos, plano y escena dicen lo mismo, y mover la mesa no obliga a rehacer la escena.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { crearPiso, conVariante, carpetaLuz, areaPoligono } from '../src/nucleo/piso.js';
import { construir, repartir, PLANOS } from '../src/escena/malla.js';
import { leerPlanta, huella } from '../src/escena/tintes.js';
import { disponerAnotaciones } from '../src/plano/geometria.js';
import { trazosReforma, nombreReforma, contornosUnidos } from '../src/plano/reforma.js';
import { exportarDXF } from '../src/exportar/dxf.js';
import { exportarPDF } from '../src/exportar/pdf.js';

const raiz = new URL('..', import.meta.url), leer = (r) => fs.readFileSync(new URL(r, raiz));
const datos = JSON.parse(leer('proyectos/la-femu/piso.json')), v = datos.variantes[0];
const hoy = crearPiso(datos), abierta = v.posiciones.map((p) => crearPiso(conVariante(datos, v.id, p.id)));
const b = leer('public/escena/planta.bin'), recursos = { planta: leerPlanta(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) };
const mallas = abierta.map((p) => construir(p, { recursos }));

test('la versión y la posición se nombran y tienen su carpeta de luz', () => {
  assert.deepEqual(abierta.map((p) => nombreReforma(p)), ['Reforma: cocina abierta · mesa en isla', 'Reforma: cocina abierta · mesa en península']);
  assert.deepEqual(abierta.map((p) => carpetaLuz(p.datos)), ['la-femu/cocina-abierta-isla', 'la-femu/cocina-abierta-peninsula']);
  assert.equal(nombreReforma(hoy), ''); assert.equal(carpetaLuz(datos), 'la-femu');
  assert.equal(conVariante(datos, 'no-existe'), datos);
  assert.equal(conVariante(datos, v.id, 'no-existe').reforma.posicion.id, 'isla');
});

test('las dos estancias unidas suman el suelo del tabique y se acotan de pared a pared', () => {
  const [p] = abierta, [u] = contornosUnidos(p);
  assert.ok(Math.abs(areaPoligono(u.poligono) - u.m2) < 0.01, `${areaPoligono(u.poligono)} / ${u.m2}`);
  const gana = p.superficies().totalInterior - hoy.superficies().totalInterior; assert.ok(gana > 0.3 && gana < 0.4, String(gana));
  const a = disponerAnotaciones(p), h = disponerAnotaciones(hoy);
  assert.equal(a.get('cocina').cotas.dibujadas.length, 1); assert.equal(h.get('cocina').cotas.dibujadas.length, 2);
  assert.ok(a.get('estar').cotas.ancho > h.get('estar').cotas.ancho + 2);
});

test('plano, PDF y DXF marcan la reforma; sin ella no hay rastro', () => {
  const [p] = abierta;
  assert.deepEqual(trazosReforma(hoy), []);
  const t = trazosReforma(p); for (const e of ['reformaQuita', 'reformaMuro', 'reformaPone']) assert.ok(t.some((k) => k.estilo === e), e);
  assert.ok(t.length > trazosReforma(p, { muebles: false }).length);
  const dxf = exportarDXF(p, { muebles: true }); assert.match(dxf, /\nREFORMA\n/); assert.match(dxf, /Reforma: cocina abierta · mesa en isla/); assert.doesNotMatch(exportarDXF(hoy), /REFORMA|Reforma/);
  assert.ok(exportarPDF(p, { muebles: true }).length > 10000);
});

test('mover la mesa solo traslada sus mallas: lo demás y el reparto de la luz son iguales', () => {
  const [A, B] = mallas, [ca, cb] = abierta.map((p) => p.datos.reforma.posicion.cajas); assert.equal(A.length, B.length);
  A.forEach((p, i) => {
    const q = B[i]; assert.deepEqual([p.id, p.mat, p.capa, p.espacio, p.pos.length], [q.id, q.mat, q.capa, q.espacio, q.pos.length]);
    const d = ca[p.id] ? [0, 1].map((k) => cb[p.id][k] - ca[p.id][k]) : [0, 0];
    for (let j = 0; j < p.pos.length; j++) if (Math.abs(p.pos[j] + (d[j % 3] ?? 0) - q.pos[j]) > 1e-4) assert.fail(p.id);
  });
  const [r, s] = mallas.map(repartir); for (const k in PLANOS) { assert.equal(r[k].cartas.length, s[k].cartas.length); assert.equal(r[k].n, s[k].n); }
});

test('al quitar los techos no queda el dintel del tabique', () => {
  const [x0, y0, x1, y1] = abierta[0].hueco.get('paso-cocina-salon').caja;
  for (const p of mallas[0]) if (['fijo', 'corte'].includes(p.capa)) for (let i = 0; i < p.pos.length; i += 3) {
    const [x, y, z] = p.pos.slice(i, i + 3); assert.ok(!(x > x0 + 0.01 && x < x1 - 0.01 && y > y0 + 0.01 && y < y1 - 0.01 && z > 2), `${p.id} ${p.capa}`);
  }
});

test('cada luz horneada corresponde a su malla', () => {
  const casos = [[datos, () => construir(hoy, { recursos })], ...abierta.map((p, i) => [p.datos, () => mallas[i]])];
  for (const [d, malla] of casos) {
    const ruta = `public/escena/luz/${carpetaLuz(d)}/luz.json`; if (!fs.existsSync(new URL(ruta, raiz))) continue; // aún sin hornear
    const m = malla(); repartir(m); // reparte: marca lo que recibe luz, que es lo que cuenta la huella
    assert.equal(JSON.parse(leer(ruta)).huella, huella(m), `${carpetaLuz(d)}: hay que volver a hornear (herramientas/LEEME.md)`);
  }
});
