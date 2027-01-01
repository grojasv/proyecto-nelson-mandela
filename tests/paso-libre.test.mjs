import test from 'node:test';
import assert from 'node:assert/strict';
import { proyectos } from './plano-proyectos.mjs';
import { crearPiso, dentroPoligono } from '../src/nucleo/piso.js';
import { enVivienda, medirLuz } from '../src/plano/luces.js';

const { piso: femu } = proyectos.find(p => p.entrada.id === 'la-femu');
const metros = (piso, par) => par && piso.medir(...par).metros;
const cerca = (a, b) => assert.ok(a && Math.abs(a - b) < 0.006, `${a} ≠ ${b}`);

test('el paso para en la silla, la mesa y el sofá, y sin muebles llega a la pared', () => {
  // Cocina: de la encimera a la silla y, sin muebles, al tabique.
  cerca(metros(femu, medirLuz(femu, [1, 2.3, 0], 0, true, true)), 0.77);
  cerca(metros(femu, medirLuz(femu, [1, 2.3, 0], 0, true, false)), 1.779);
  // Entre las dos sillas no se cuela hasta la mesa.
  cerca(metros(femu, medirLuz(femu, [1, 2.1, 0], 0, true, true)), 0.77);
  // Junto al frente del sofá: hasta la mesa de centro, no de pared a pared.
  cerca(metros(femu, medirLuz(femu, [3.3, 2.4, 0], 0, true, true)), 1.044);
  cerca(metros(femu, medirLuz(femu, [3.3, 2.4, 0], 0, true, false)), 4.63);
  // Entre el sofá y la mesa de centro no cabe una persona a lo largo; a lo ancho se mide la rendija.
  assert.equal(medirLuz(femu, [4, 2.45, 0], 0, true, true), null);
  cerca(metros(femu, medirLuz(femu, [4, 2.45, 0], 1, true, true)), 0.4);
});

test('estorba lo que cuelga a la altura de la cabeza, no lo que queda por encima', () => {
  const con = z => crearPiso({ ...femu.datos, equipamiento: [...femu.datos.equipamiento, { id: 'estante', tipo: 'muebleAlto', caja: [2.1, 2, 2.409, 2.6], z, fuente: 'foto' }] });
  cerca(metros(femu, medirLuz(con([1.6, 1.9]), [1, 2.3, 0], 0, true, false)), 1.47);
  cerca(metros(femu, medirLuz(con([2, 2.4]), [1, 2.3, 0], 0, true, false)), 1.779);
});

test('la misma pareja de objetos lleva siempre el mismo margen', () => {
  // Del frente de la encimera al tabique, con cajones, lavavajillas o fregadero debajo.
  const margenes = new Set();
  for (let y = 2; y < 4; y += 0.07) for (const z of [0, 0.27]) margenes.add(femu.medir(...medirLuz(femu, [1.2, y, z], 0, true, false)).margen.toFixed(4));
  assert.equal(margenes.size, 1);
  // A unos centímetros de la puerta, la pared sigue siendo la pared.
  const [x0, y0] = femu.hueco.get('puerta-cocina').caja;
  assert.equal(femu.origenDePunto([x0, y0, 0]).id, 'puerta-cocina');
  assert.equal(femu.origenDePunto([x0 - 0.02, y0, 0]).id, 'tabique-recibidor-cocina');
});

for (const { entrada, piso } of proyectos) test(entrada.id + ': ningún paso atraviesa un obstáculo', () => {
  const todos = { true: piso.obstaculos({ muebles: true, altura: 1.9 }), false: piso.obstaculos({ altura: 1.9 }) };
  let n = 0;
  for (const e of piso.datos.espacios) for (const [u, v] of e.poligono) for (const [dx, dy] of [[.4, .4], [-.4, .4], [.4, -.4], [-.4, -.4], [.9, .9], [-.9, -.9]]) {
    const p = [u + dx, v + dy, 0];
    if (!dentroPoligono(e.poligono, ...p)) continue;
    for (const muebles of [true, false]) for (const eje of [0, 1]) {
      const par = medirLuz(piso, p, eje, true, muebles);
      if (!par) continue;
      n++;
      const [a, b] = par;
      for (let t = 0.02; t < 1; t += 0.02) {
        const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        assert.ok(!todos[muebles].some(o => dentroPoligono(o.poligono, ...q)), `${e.id}: ${p} eje ${eje}`);
      }
    }
  }
  assert.ok(n > 30);
});

test('un punto fuera de la vivienda no se puede medir; sus muros sí', () => {
  assert.equal(enVivienda(femu, [-5, 1]), false);
  assert.equal(enVivienda(femu, [1, 2]), true);
  for (const m of femu.datos.muros) assert.ok(enVivienda(femu, (m.poligono ?? femu.solidos.find(s => s.muro === m.id)?.poligono ?? [[1, 2]])[0]), m.id);
});
