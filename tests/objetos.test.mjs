// Los objetos nuevos (cocina de barras, baños, galería, mecanismos, taburetes…), sobre un piso inventado.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { crearPiso, planta } from '../src/nucleo/piso.js';
import { construir, DIBUJOS } from '../src/escena/malla.js';
import { Obra } from '../src/escena/obra.js';
import { ponerEquipamiento, ponerInstalaciones } from '../src/escena/partes/equipo.js';
import { ponerMuebles } from '../src/escena/partes/muebles.js';
import { piezasParaExportar } from '../src/escena/exportable.js';
import { muestrario, girado } from './apoyo/muestrario.mjs';

const OBJETOS = ['equipamiento', 'instalaciones', 'muebles'], LISTA = OBJETOS.flatMap((k) => muestrario[k]), IDS = new Set(LISTA.map((q) => q.id));
/** Piezas por id, y los avisos de «sin dibujo» que salgan al hacerlas. */
function montar(datos, hacer = (p) => construir(p, { exterior: false })) {
  const avisos = [], antes = console.warn; console.warn = (...a) => avisos.push(a.join(' ')); let l; try { l = hacer(crearPiso(datos)); } finally { console.warn = antes; }
  const r = new Map(); for (const p of l) if (IDS.has(p.id)) r.set(p.id, [...(r.get(p.id) ?? []), p]); return { r, avisos };
}
const recto = montar(muestrario), triangulos = (l) => l.reduce((s, p) => s + p.idx.length / 3, 0);

test('cada objeto tiene dibujo, sin números rotos ni índices fuera de sitio', () => {
  assert.deepEqual(recto.avisos, []);
  for (const q of LISTA) {
    const l = recto.r.get(q.id); assert.ok(l?.length, `${q.id} (${q.tipo}) no dibuja nada`);
    for (const p of l) { assert.ok([p.pos, p.nor, p.uv].every((a) => a.every(Number.isFinite)), `${q.id}: número roto`); assert.ok(Math.max(...p.idx) < p.pos.length / 3, q.id); }
  }
});

test('lo fijo y los muebles caben en su caja, salvo tiradores, tubos y mandos', () => {
  const SALE = { campana: 0.01, barandilla: 0.03, celosiaLamas: 0.02, climaExterior: 0.03, sofa: 0.05, cama: 0.06, mampara: 0.75, toldo: 0.03 }; // la mampara, por su tirante
  for (const q of [...muestrario.equipamiento, ...muestrario.muebles]) {
    const m = SALE[q.tipo] ?? 0.065; let x = 0;
    for (const p of recto.r.get(q.id)) if (!DIBUJOS.has(p.mat)) for (let i = 0; i < p.pos.length; i += 3) x = Math.max(x, q.caja[0] - p.pos[i], p.pos[i] - q.caja[2], q.caja[1] - p.pos[i + 1], p.pos[i + 1] - q.caja[3]);
    assert.ok(x <= m, `${q.id} sale ${(x * 100).toFixed(1)} cm de su caja`);
  }
});

test('ligeros: pocos triángulos por objeto', () => {
  const MAX = { sofa: 17000, cama: 20000, comoda: 4500, escritorio: 9000, mesaComedor: 9000 };
  for (const q of LISTA) { const n = triangulos(recto.r.get(q.id)); assert.ok(n <= (MAX[q.tipo] ?? 3600), `${q.id} (${q.tipo}): ${n} triángulos`); }
});

test('girar un objeto gira su malla entera, sin deformarla', () => {
  const g = 30, t = (g * Math.PI) / 180, [c, s] = [Math.cos(t), Math.sin(t)], vuelta = montar(girado(g));
  for (const q of [...muestrario.equipamiento, ...muestrario.muebles]) {
    if (['encimera', 'frente'].includes(q.tipo)) continue; // su forma depende de lo que tienen al lado
    const a = recto.r.get(q.id), b = vuelta.r.get(q.id), cx = (q.caja[0] + q.caja[2]) / 2, cy = (q.caja[1] + q.caja[3]) / 2; let peor = 0;
    const capa = (l) => l.filter((p) => p.capa !== 'corte'), [A, B] = [capa(a), capa(b)]; assert.equal(A.length, B.length, q.id);
    A.forEach((p, k) => { for (let i = 0; i < p.pos.length; i += 3) { const x = p.pos[i] - cx, y = p.pos[i + 1] - cy; peor = Math.max(peor, Math.hypot(cx + x * c - y * s - B[k].pos[i], cy + x * s + y * c - B[k].pos[i + 1], p.pos[i + 2] - B[k].pos[i + 2])); } });
    assert.ok(peor < 1e-6, `${q.id}: ${peor}`);
  }
  const p = planta({ caja: [0, 0, 2, 2], giro: g })[0]; assert.ok(Math.abs(p[0] - (1 - c + s)) < 1e-9 && Math.abs(p[1] - (1 - s - c)) < 1e-9); // el mismo sentido de giro que usa el plano
});

test('el modelo que se descarga lleva todos los objetos, con menos triángulos', () => {
  const { r } = montar(muestrario, (p) => piezasParaExportar(p, { muebles: true })); let a = 0, b = 0;
  for (const q of LISTA) { if (q.tipo !== 'registro') assert.ok(r.get(q.id)?.length, q.id); a += triangulos(r.get(q.id) ?? []); b += triangulos(recto.r.get(q.id)); }
  assert.ok(a < b, `${a} frente a ${b}`);
});

test('La Femu: todo lo que dicen los datos tiene dibujo', () => {
  const datos = JSON.parse(fs.readFileSync(new URL('../proyectos/la-femu/piso.json', import.meta.url))), avisos = [], antes = console.warn; console.warn = (...a) => avisos.push(a.join(' '));
  const o = new Obra({ detalle: 1, recursos: {} }), piso = crearPiso(datos);
  try { ponerEquipamiento(o, piso); ponerInstalaciones(o, piso); ponerMuebles(o, piso); } finally { console.warn = antes; }
  const ids = new Set(o.piezas.filter((p) => p.idx.length).map((p) => p.id)); assert.deepEqual(avisos, []); assert.deepEqual(OBJETOS.flatMap((k) => datos[k]).filter((q) => !ids.has(q.id)).map((q) => q.id), []);
});
