// Prepara la malla para hornear la luz: node herramientas/exportar-luz.mjs <proyecto> [<variante> [<posición>]] <carpeta de trabajo>
import fs from 'node:fs';
import path from 'node:path';
import { crearPiso, conVariante, carpetaLuz } from '../src/nucleo/piso.js';
import { construir, repartir, empaquetar, uvCarta, fundir, PLANOS, DIBUJOS } from '../src/escena/malla.js';
import { tinte, leerPlanta, huella } from '../src/escena/tintes.js';

const args = process.argv.slice(2), dir = args.pop(), [id, variante, posicion] = args; if (!id) throw new Error('Uso: exportar-luz.mjs <proyecto> [<variante> [<posición>]] <carpeta>');
const raiz = new URL('..', import.meta.url), leer = (r) => fs.readFileSync(new URL(r, raiz));
const base = JSON.parse(leer(`proyectos/${id}/piso.json`)), datos = conVariante(base, variante, posicion), piso = crearPiso(datos);
const b = leer('public/escena/planta.bin'), planta = leerPlanta(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const piezas = construir(piso, { recursos: { planta } }), partes = repartir(piezas);
fs.mkdirSync(dir, { recursive: true });
const sal = (n, a) => { fs.writeFileSync(path.join(dir, n + '.bin'), Buffer.from(a.buffer, a.byteOffset, a.byteLength)); return a.length; };
if (variante && (datos === base || (posicion && datos.reforma.posicion?.id !== posicion))) throw new Error(`No existe ${variante} ${posicion ?? ''} en ${id}`);
const info = { id: carpetaLuz(datos), huella: huella(piezas), sol: datos.orientacion.sol, atlas: {}, focos: [] };

// lo que tapa y rebota la luz
const NO = new Set(['vidrio', 'acido', 'malla', 'barrotes', ...DIBUJOS]);
for (const [nombre, capas] of [['fijo', ['fijo', 'techo', 'ext', 'propio', 'horno']], ['mueble', ['mueble']]]) {
  const g = fundir(piezas.filter((p) => capas.includes(p.capa) && !NO.has(p.mat)), (p) => p.mat), col = [], pos = [], idx = []; let v = 0;
  for (const [mat, q] of g) {
    const t = tinte(mat, datos.acabados) ?? [1, 1, 1];
    for (let i = 0; i < q.nv; i++) { for (let k = 0; k < 3; k++) col.push(Math.min(0.86, mat === 'espejo' ? 0.7 : q.color[i * 3 + k] * t[k])); pos.push(q.position[i * 3], -q.position[i * 3 + 2], q.position[i * 3 + 1]); }
    for (const k of q.index) idx.push(k + v); v += q.nv;
  }
  sal(nombre + '-pos', Float32Array.from(pos)); sal(nombre + '-col', Float32Array.from(col)); sal(nombre + '-idx', Uint32Array.from(idx));
}
// lo que recibe: una malla de cartas y otra de cuadraditos, uno por vértice suelto
for (const k in PLANOS) {
  const { cartas, sueltos, n } = partes[k], lado = PLANOS[k].lado, sitio = empaquetar(cartas, PLANOS[k]);
  sal(k + '-sitio', sitio);
  const P = [], U = [];
  cartas.forEach((c, i) => { for (let e = 0; e < 4; e++) { const p = c.pieza, v = (c.v + e) * 3; for (let m = 0; m < 3; m++) P.push((c.marco?.[e][m] ?? p.pos[v + m]) + p.nor[c.v * 3 + m] * 0.0012); U.push(...uvCarta(sitio, i, e, lado, 0)); } });
  sal(k + '-cartas-pos', Float32Array.from(P)); sal(k + '-cartas-uv', Float32Array.from(U));
  const N = cartas.flatMap((c) => c.pieza.nor.slice(c.v * 3, c.v * 3 + 3)); sal(k + '-cartas-nor', Float32Array.from(N));
  // vértice suelto: se mete un poco hacia el centro de sus triángulos para no caer justo en el rincón
  const centros = new Map(), Q = new Float32Array(n * 6), piezaDe = new Int32Array(n), numero = new Map();
  for (let i = 0; i < n; i++) {
    const p = sueltos[i * 2], v = sueltos[i * 2 + 1];
    if (!numero.has(p)) numero.set(p, numero.size); piezaDe[i] = numero.get(p);
    if (!centros.has(p)) {
      const s = new Float32Array(p.pos.length), m = new Uint16Array(p.pos.length / 3);
      for (let t = 0; t < p.idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = p.idx[t + e]; m[a]++; for (let w = 0; w < 3; w++) s[a * 3 + w] += (p.pos[p.idx[t] * 3 + w] + p.pos[p.idx[t + 1] * 3 + w] + p.pos[p.idx[t + 2] * 3 + w]) / 3; }
      centros.set(p, [s, m]);
    }
    const [s, m] = centros.get(p), d = [0, 1, 2].map((w) => s[v * 3 + w] / Math.max(1, m[v]) - p.pos[v * 3 + w]), l = Math.hypot(...d) || 1, f = m[v] ? Math.min(0.012, l * 0.3) / l : 0;
    for (let w = 0; w < 3; w++) { Q[i * 6 + w] = p.pos[v * 3 + w] + d[w] * f + p.nor[v * 3 + w] * 0.003; Q[i * 6 + 3 + w] = p.nor[v * 3 + w]; }
  }
  sal(k + '-sueltos', Q); sal(k + '-sueltos-pieza', piezaDe); info.atlas[k] = { lado, espacios: k === 'fijo' ? cartas.map((c) => (c.pieza.id === 'blanco' || c.pieza.id === 'azulejo' ? c.pieza.espacio : '')) : undefined, cartas: cartas.length, sueltos: n, dens: sitio.escala };
}
// luces encendidas: las de las estancias sin ventana
const conVentana = new Set(datos.huecos.filter((h) => ['ventana','balconera'].includes(h.tipo)).flatMap((h) => h.une));
for (const p of datos.instalaciones) if (['foco', 'plafon'].includes(p.tipo) && !conVentana.has(p.espacio)) info.focos.push({ tipo: p.tipo, p: [p.x, p.y, p.z], r: p.ancho / 2 });
for (const q of datos.equipamiento) if (q.tipo === 'tiraLed') info.focos.push({ tipo: 'tira', caja: q.caja, z: q.z });
for (const q of datos.equipamiento) if (q.luz) info.focos.push({ tipo: 'espejo', caja: q.caja, z: q.z, frente: q.frente });
fs.writeFileSync(path.join(dir, 'info.json'), JSON.stringify(info, null, 1)); console.log(Object.entries(info.atlas).map(([k, a]) => `${k}: ${a.cartas} cartas, ${a.sueltos} vértices, ${a.dens.toFixed(0)} texel/m`).join(' · '), info.huella, info.focos.length, 'luces');
