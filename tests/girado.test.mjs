// Plantas giradas: un piso de prueba con una fachada en ángulo, sin depender de ningún proyecto real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearPiso, planta, aLocal, aPlano, areaPoligono, conVariante } from '../src/nucleo/piso.js';

const f = { fuente: 'plano', margen: 0.04 };
export const datosGirados = {
  formato: 'piso/1', unidades: 'm', proyecto: { id: 'prueba', nombre: 'Prueba', subtitulo: '' },
  fuentes: { foto: { nombre: 'Foto', margen: 0.03 }, plano: { nombre: 'Plano', margen: 0.04 }, tabla: { nombre: 'Tabla', margen: null }, supuesto: { nombre: 'Supuesta', margen: 0.1 } },
  alturas: { libre: { valor: 2.6, ...f }, falsoTecho: { valor: 2.3, ...f }, forjado: { valor: 0.3, ...f }, zocalo: { valor: 0.07, ...f } },
  espacios: [{ id: 'sala', nombre: 'Sala', numero: 1, poligono: [[0, 0], [4, 0], [4 - Math.tan(Math.PI / 36) * 3, 3], [0, 3]], techo: { z: 2.6, ...f }, suelo: 'roble', paredes: 'blanco' }],
  muros: [
    { id: 'oeste', tipo: 'tabique', caja: [-0.1, 0, 0, 3], z: [0, 2.6], ...f },
    { id: 'este', tipo: 'fachada', giro: 5, poligono: [[4, 0], [4.3, 0], [4.3 - Math.tan(Math.PI / 36) * 3, 3], [4 - Math.tan(Math.PI / 36) * 3, 3]], z: [0, 2.6], ...f },
  ],
  huecos: [{ id: 'balconera', tipo: 'balconera', muro: 'este', giro: 5, caja: [3.72, 0.7, 4.32, 2.2], z: [0, 2.1], une: ['sala', null], hojas: [{ tipo: 'corredera', carril: 0, de: 0.7, a: 1.45 }], marco: 0.07, cajon: 0, ...f }],
  tiposDeMuro: {}, equipamiento: [], instalaciones: [], muebles: [{ id: 'mesa', tipo: 'mesaCentro', caja: [1, 1, 2, 1.5], giro: 30, z: [0, 0.4], frente: 'sur', espacio: 'sala', nombre: 'Mesa' }],
  acabados: {}, orientacion: { sol: { azimutPlano: 20, altura: 24 } }, exterior: {}, recorrido: [], tabla: { filas: [], totalInterior: 12 },
};
const piso = crearPiso(datosGirados), vol = (l) => l.reduce((a, s) => a + areaPoligono(s.poligono) * (s.z[1] - s.z[0]), 0);

test('ida y vuelta entre el plano y los ejes de un objeto girado', () => {
  const o = datosGirados.muebles[0], p = aPlano(o, [1, 1]), q = aLocal(o, p);
  assert.ok(Math.hypot(q[0] - 1, q[1] - 1) < 1e-12); assert.ok(Math.abs(areaPoligono(planta(o)) - 0.5) < 1e-12);
});
test('un hueco en un muro girado quita justo su volumen y lo deja en piezas convexas', () => {
  const l = piso.solidos.filter((s) => s.muro === 'este'), lleno = areaPoligono(datosGirados.muros[1].poligono) * 2.6;
  const grueso = 0.3 * Math.cos(Math.PI / 36); assert.ok(Math.abs(lleno - vol(l) - 1.5 * grueso * 2.1) < 1e-6, String(lleno - vol(l)));
  for (const s of l) { const p = s.poligono, n = p.length, g = p.map((a, i) => { const b = p[(i + 1) % n], c = p[(i + 2) % n]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); }); assert.ok(g.every((k) => k > -1e-9) || g.every((k) => k < 1e-9)); }
});
test('no se atraviesa un muro girado, y por la hoja abierta sí se pasa', () => {
  const obs = piso.obstaculos({ muebles: true }), t = Math.tan(Math.PI / 36);
  const [x, y] = piso.mover([3, 2.6], [5, 2.6], 0.2, obs); assert.ok(x + 0.2 / Math.cos(Math.PI / 36) <= 4 - t * y + 1e-3, String(x));
  assert.ok(piso.mover([3.2, 1.1], [5, 1.1], 0.2, obs)[0] < 4); assert.ok(piso.mover([3.2, 1.85], [5, 1.9], 0.2, obs)[0] > 4.5);
  for (const o of obs) assert.ok(o.poligono.length >= 3);
});
test('medir engancha con las esquinas giradas', () => {
  const [a, b] = [[3.72, 0.7], [3.72, 2.2]].map((p) => [...aPlano(datosGirados.huecos[0], p), 0]), m = piso.medir(a, b);
  assert.ok(Math.abs(m.metros - 1.5) < 1e-9); assert.equal(m.extremos[0].id, 'balconera');
});
test('una variante quita, cambia y pone sin tocar los datos de partida', () => {
  const d = { ...datosGirados, variantes: [{ id: 'v', quita: ['oeste'], cambia: { mesa: { giro: 0 } }, pone: { muros: [{ id: 'nuevo', tipo: 'tabique', caja: [0, 0, 0.1, 1], z: [0, 2.6], ...f }] }, posiciones: [{ id: 'a', cajas: { mesa: [0, 0, 1, 1] } }, { id: 'b', cajas: { mesa: [2, 2, 3, 3] } }] }] };
  const v = conVariante(d, 'v', 'b'); assert.deepEqual(v.muros.map((m) => m.id), ['este', 'nuevo']); assert.deepEqual(v.muebles[0].caja, [2, 2, 3, 3]); assert.equal(v.muebles[0].giro, 0);
  assert.equal(d.muros.length, 2); assert.equal(conVariante(d, null), d); assert.deepEqual(conVariante(d, 'v').muebles[0].caja, [0, 0, 1, 1]);
});
