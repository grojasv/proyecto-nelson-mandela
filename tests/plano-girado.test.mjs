import test from 'node:test';
import assert from 'node:assert/strict';
import { crearPiso, aPlano, planta, alBorde } from '../src/nucleo/piso.js';
import { ajustarPuntoAIman2D, carasIman2D, puntosIman2D, geometriaHueco, disponerAnotaciones } from '../src/plano/geometria.js';
import { cadenas } from '../src/plano/cadenas.js';
import { medirLuz } from '../src/plano/luces.js';
import { carpinteria, trazosEquipamiento, trazosMueble } from '../src/plano/simbolos.js';
import { exportarDXF, exportarPDF } from '../src/exportar/index.js';
import { PT_POR_MM } from '../src/exportar/pdf.js';
import { datosGirados } from './girado.test.mjs';
import { proyectos } from './plano-proyectos.mjs';

const piso = crearPiso(datosGirados);
const { piso: femu } = proyectos.find(p => p.entrada.id === 'la-femu');
const cerca = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);
const distancia = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

test('cada cota llega a las dos caras y la cadena sigue las jambas a 5°', () => {
  const { cotas } = disponerAnotaciones(piso).get('sala');
  for (const c of [cotas.horizontal, cotas.vertical]) {
    for (const p of [c.p0, c.p1]) cerca(alBorde(datosGirados.espacios[0].poligono, ...p).d, 0);
    cerca(distancia(c.p0, c.p1), c.metros);
  }
  const fila = cadenas(piso);
  assert.equal(fila.length, 3);
  cerca(fila[1].metros, 1.5);
  for (const [i, c] of fila.entries()) {
    cerca(c.angulo, -85);
    cerca(c.metros, distancia(c.p0, c.p1));
    if (i) {
      cerca(distancia(c.p0, fila[i - 1].p1), 0);
      assert.ok(distancia(c.textoPos, fila[i - 1].textoPos) >= 0.53);
    }
  }
});

test('imán en ambas direcciones de la pared girada y en los ejes del plano', () => {
  const h = datosGirados.huecos[0], desde = aPlano(h, [3.72, 0.7]);
  const caras = carasIman2D(piso), imanes = puntosIman2D(piso);
  assert.ok(imanes.some(q => q.jamba && distancia(q.p, desde) < 1e-6));
  for (const destino of [aPlano(h, [2.4, 0.7]), aPlano(h, [3.72, 1.7]), [1.32, desde[1]]]) {
    const { p } = ajustarPuntoAIman2D(destino[0] + 0.01, destino[1] + 0.01, imanes, caras, { desde, radioCara: 0.045 });
    assert.ok(distancia(p, destino) < 0.016);
  }
});

test('luces perpendiculares y paso entre muebles girados a distintas orientaciones', () => {
  for (const giro of [5, -12, 31, 45, 74]) {
    const marco = { giro, caja: [0, 0, 4, 4] };
    const objeto = (id, x, w) => {
      const [a, b] = aPlano(marco, [x, 2]);
      return { id, giro, tipo: 'tabique', caja: [a - w / 2, b - 2, a + w / 2, b + 2], z: [0, 2.6] };
    };
    const p = crearPiso({ ...datosGirados, huecos: [], muros: [objeto('a', -0.1, 0.2), objeto('b', 4.1, 0.2)], muebles: [objeto('m', 0.5, 1)] });
    const eje = giro > 45 ? 1 : 0;
    for (const paso of [true, false]) {
      const [a, b] = medirLuz(p, [2, 2, 0], eje, paso);
      cerca(distancia(a, b), paso ? 3 : 4);
      cerca(distancia(b, aPlano(marco, [4, 2])), 0);
    }
  }
});

test('las correderas no barren y el eje de una hoja abatible gira con su ventana', () => {
  const h = datosGirados.huecos[0], geo = geometriaHueco(piso, h);
  assert.equal(geo.hojas[0].tipo, 'corredera');
  assert.ok(carpinteria(piso, geo).length > 5);
  const puerta = { ...h, tipo: 'puerta', hojas: [{ tipo: 'abatible', bisagra: 'norte', hacia: 'sala' }] };
  const [hoja] = geometriaHueco(piso, puerta).hojas;
  cerca(distancia(hoja.bisagra, planta(h)[0]), 0);
  cerca(distancia(hoja.abierto, aPlano(h, [2.22, 0.7])), 0);
  cerca(hoja.angCerrado, 95 * Math.PI / 180);
});

test('dos ventanas en esquina comparten un montante y el travesaño se distingue', () => {
  const marco = { tipo: 'ventana', hojas: [{ tipo: 'fija', de: 0, a: 2, travesano: 1 }] };
  const huecos = [{ ...marco, id: 'a', esquina: 'b', caja: [0, -0.1, 2, 0.1] },
    { ...marco, id: 'b', esquina: 'a', caja: [1.9, 0, 2.1, 2] }];
  const p = crearPiso({ ...datosGirados, huecos: huecos.map(h => ({ ...h, z: [0.8, 2], une: ['sala', null] })) });
  const trazos = p.datos.huecos.flatMap(h => carpinteria(p, geometriaHueco(p, h)));
  assert.equal(trazos.filter(t => t.tipo === 'rect').length, 1);
  assert.equal(trazos.filter(t => t.estilo === 'muebleAlto').length, 2);
});

test('símbolos de cocina, baño, exterior y muebles con trazos propios', () => {
  for (const tipo of ['banera','mampara','campana','frigorifico','torreHorno','lavavajillas','celosiaLamas','toldo','climaExterior','caldera','lavadora','barra','taburete','mesaAlta','comoda']) {
    const trazar = ['taburete','mesaAlta','comoda'].includes(tipo) ? trazosMueble : trazosEquipamiento;
    const trazos = trazar({ tipo, tipoHoja: 'corredera', caja: [0, 0, 0.6, 0.8], giro: 5 });
    assert.ok(trazos.length > (tipo === 'toldo' ? 0 : 1), tipo);
    for (const t of trazos) assert.ok(Object.values(t).every(v => typeof v === 'string' || Number.isFinite(v)));
  }
});

test('DXF en metros con cota girada real y PDF en A3 a 1:75 cuando a 1:50 no cabe', () => {
  const dxf = exportarDXF(piso, { muebles: true });
  assert.match(dxf, /\n50\n85\n100\nAcDbRotatedDimension/);
  assert.doesNotMatch(dxf, /NaN|Infinity|undefined/);
  const a3 = `/MediaBox [0 0 ${(420 * PT_POR_MM).toFixed(4)} ${(297 * PT_POR_MM).toFixed(4)}]`;
  for (const [p, escala] of [[piso, 50], [femu, 75]]) {
    const pdf = Buffer.from(exportarPDF(p, { muebles: true })).toString('latin1');
    assert.ok(pdf.includes(a3) && pdf.includes(`Escala 1:${escala} `), `esperado 1:${escala}`);
    assert.doesNotMatch(pdf, /NaN|Infinity|undefined/);
  }
});

test('La Femu: una sola pared inclinada no tuerce las cotas y el paso de entrada no cuenta como habitación', () => {
  const anotaciones = disponerAnotaciones(femu);
  for (const [id, { cotas: { horizontal: h, vertical: v } }] of anotaciones) {
    const recta = Math.abs(h.p0[1] - h.p1[1]) < 1e-9 && Math.abs(v.p0[0] - v.p1[0]) < 1e-9;
    assert.equal(recta, id !== 'balcon', id);
  }
  const mide = (id, k, a, b) => { const m = anotaciones.get(id).cotas[k]; assert.ok(m >= a && m <= b, `${id} ${k}: ${m}`); };
  mide('estar', 'largo', 5.346, 5.348);
  mide('principal', 'ancho', 3.40, 3.57); mide('principal', 'largo', 2.9, 3.13);
  mide('dormitorio1', 'ancho', 4.047, 4.049); mide('dormitorio2', 'ancho', 4.24, 4.39);
});

test('La Femu: entre paredes y paso libre van rectos si una cara lo es, y siguen la fachada en el balcón', () => {
  for (const paso of [false, true]) {
    const [a, b] = medirLuz(femu, [6.7, -2.1, 0], 0, paso);
    cerca(a[1], b[1]);
    const [c, d] = medirLuz(femu, [8.2, -3, 0], 0, paso);
    assert.ok(Math.abs(Math.atan2(d[1] - c[1], d[0] - c[0]) * 180 / Math.PI - 3.3) < 0.01);
  }
});

test('La Femu: cada cadena de cotas va junto al muro que mide y sin pisar a otra', () => {
  for (const papel of [1, 1.5]) {
    const filas = cadenas(femu, true, papel);
    for (const id of ['ventana-esquina-este', 'ventana-esquina-sur']) {
      const h = femu.hueco.get(id), largo = id.endsWith('sur') ? 0.74 : 1.012;
      const c = filas.find(c => Math.abs(c.metros - largo) < 0.002);
      assert.ok(alBorde(planta(h), ...c.p0).d < 0.4 * papel, id);
    }
    filas.forEach((c, i) => filas.slice(i + 1).forEach(q => assert.ok(distancia(c.textoPos, q.textoPos) > 0.5 * papel)));
  }
});

test('La Femu: la misma cota da el mismo número en pantalla, PDF y DXF, con y sin muebles', () => {
  const cifras = (o) => [...disponerAnotaciones(femu, o)].map(([id, { cotas: c }]) => `${id} ${c.ancho.toFixed(3)} ${c.largo.toFixed(3)}`);
  const pantalla = cifras();
  for (const o of [{ incluirMuebles: false }, { papel: 1.5 }, { papel: 1.5, incluirMuebles: false }]) assert.deepEqual(cifras(o), pantalla);
});
