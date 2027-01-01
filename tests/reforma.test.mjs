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
import { sitioEtiqueta } from '../src/exportar/planta-pdf.js';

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
});

test('el PDF de la reforma lleva una segunda hoja con lo que cambia; sin reforma, una sola', () => {
  const pdf = (q, mas) => Buffer.from(exportarPDF(q, { muebles: true, ...mas })).toString('latin1'), con = (texto) => crearPiso(conVariante({ ...datos, variantes: [{ ...v, posiciones: v.posiciones.map((k) => ({ ...k, texto })) }] }, v.id, 'peninsula'));
  const a = pdf(con('Frase de prueba.')); assert.match(a, /\/Count 2\b/);
  for (const s of ['(Qu\\351 cambia)', 'Mesa: pen', 'Frase de prueba.', 'Se quita', 'Se pone', 'Se queda', 'Hay que confirmar', 'documento de obra']) assert.ok(a.includes(s), s);
  assert.match(pdf(con(undefined)), /\/Count 2\b/);
  const hoja = pdf(hoy); assert.match(hoja, /\/Count 1\b/); assert.doesNotMatch(hoja, /Se queda/);
  const medidas = Array.from({ length: 40 }, (_, i) => ({ a: [3, i * 0.1, 0], b: [5, i * 0.1, 0] })), larga = pdf(abierta[0], { medidas }); assert.match(larga, /\/Count 3\b/); assert.match(larga, /en la hoja 3\)/);
  assert.match(pdf(abierta[0], { medidas: medidas.slice(0, 7) }), /\/Count 2\b/); // si caben junto al plano, no piden otra hoja
});

test('en el PDF, la etiqueta de una medida busca sitio sin pisar cotas ni salirse de la zona', () => {
  const pisa = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3], linea = { a: [20, 50], b: [60, 50] };
  const libre = sitioEtiqueta(linea, 16, 3.6, []); assert.deepEqual(libre, { coste: 0, caja: [32, 47.7, 48, 51.3], guia: null });
  const cota = [30, 47, 50, 53], corrida = sitioEtiqueta(linea, 16, 3.6, [cota]); assert.ok(!pisa(corrida.caja, cota));
  const llena = [10, 44, 70, 56], lejos = sitioEtiqueta(linea, 16, 3.6, [llena]); assert.ok(!pisa(lejos.caja, llena)); assert.ok(lejos.guia, 'lejos de su línea, unida con un trazo');
  const zona = [0, 40, 100, 100], dentro = sitioEtiqueta(linea, 16, 3.6, [[10, 42, 70, 58]], [], zona); assert.ok(dentro.caja[1] >= 58 && dentro.caja[3] <= 100);
});

test('del suelo al techo de la cocina, el mismo margen en la ficha que al medir, también junto al paso', () => {
  const [p] = abierta, { techo } = p.espacio.get('cocina'), [x0, y0, x1, y1] = p.hueco.get('paso-cocina-salon').caja;
  for (const [x, y] of [[1.3, 2], [x0 - 0.02, 2], [x0, y0], [(x0 + x1) / 2, 2], [x1, y1], [x1 + 0.5, 2]]) {
    const m = p.medir([x, y, 0], [x, y, techo.z]); assert.deepEqual([m.fuente, m.margen], [techo.fuente, techo.margen], `${x} ${y}`);
  }
  assert.equal(p.medir([1.3, 2, 0], [1.3, 2, 2.2]).fuente, 'supuesto');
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
