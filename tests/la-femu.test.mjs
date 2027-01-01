import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { crearPiso, planta } from '../src/nucleo/piso.js';

const datos = JSON.parse(fs.readFileSync(new URL('../proyectos/la-femu/piso.json', import.meta.url), 'utf8')), piso = crearPiso(datos);
const dentro = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [u, v] = P[j]; if (b > y !== v > y && x < ((u - a) * (y - b)) / (v - b) + a) c = !c; } return c; };

test('La Femu: las superficies cuadran con la tabla del proyecto', () => {
  for (const f of datos.tabla.filas) {
    const a = f.espacios.reduce((s, id) => s + piso.areaEspacio(id), 0), tope = f.nota?.includes('mide menos') ? 0.06 : 0.05;
    assert.ok(Math.abs(a - f.m2) / f.m2 < tope, `${f.nombre}: ${a.toFixed(2)} m² frente a ${f.m2}`);
  }
});

test('La Femu: muros y estancias no se pisan, y cada hueco está en su muro', () => {
  const todo = [...datos.espacios.map((e) => [e.id, e.poligono]), ...datos.muros.map((m) => [m.id, planta(m)])], pisan = new Map();
  for (let x = -6.1; x < 8.8; x += 0.031) for (let y = -7.9; y < 6.2; y += 0.031) { const k = todo.filter(([, P]) => dentro(P, x, y)).map(([id]) => id); if (k.length > 1) pisan.set(k.join(' + '), (pisan.get(k.join(' + ')) ?? 0) + 1); }
  assert.deepEqual([...pisan].filter(([, n]) => n > 2), []);
  for (const h of datos.huecos) {
    const m = datos.muros.find((k) => k.id === h.muro), q = planta(h); assert.ok(m, h.id);
    const c = [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length];
    assert.ok(dentro(planta(m), ...c), `${h.id} fuera de ${h.muro}`);
  }
});

test('La Femu: el recorrido empieza dentro de cada estancia y todo acabado existe', () => {
  for (const r of datos.recorrido) assert.ok(dentro(datos.espacios.find((e) => e.id === r.espacio).poligono, ...r.en), r.texto);
  for (const q of [...datos.huecos, ...datos.equipamiento]) if (q.acabado) assert.ok(datos.acabados[q.acabado], `${q.id}: ${q.acabado}`);
  for (const e of datos.espacios) assert.ok(datos.acabados[e.suelo], e.suelo);
});
