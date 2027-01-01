// De los datos a las piezas, y de las piezas a mallas fundidas con sitio en el mapa de luz.
import { Obra } from './obra.js';
import { oblicuo, ponerMuros } from './partes/muros.js';
import { ponerHuecos } from './partes/huecos.js';
import { ponerEquipamiento, ponerInstalaciones } from './partes/equipo.js';
import { ponerMuebles } from './partes/muebles.js';
import { ponerExterior } from './partes/exterior.js';

export function construir(piso, { recursos = {}, detalle = 1, muebles = true, exterior = true } = {}) {
  const o = new Obra({ detalle, recursos });
  ponerMuros(o, piso); ponerHuecos(o, piso);
  const { datos } = piso;
  const equipo = oblicuo(piso) ? { ...piso, datos:{ ...datos, equipamiento:datos.equipamiento.filter(q=>q.tipo!=='losa') } } : piso;
  ponerEquipamiento(o, equipo); ponerInstalaciones(o, piso);
  if (muebles) ponerMuebles(o, piso);
  if (exterior) ponerExterior(o, piso);
  return o.piezas.filter((p) => p.idx.length);
}

/** Qué mapa de luz usa cada capa. 'corte' y 'horno' no llevan. */
export const ATLAS = { fijo: 'fijo', techo: 'fijo', mueble: 'mueble', ext: 'ext', propio: 'ext' };
export const PLANOS = { fijo: { lado: 2048, dens: 64 }, mueble: { lado: 1024, dens: 64 }, ext: { lado: 1024, dens: 6 } };
/** Juntas, lamas y sombras de contacto: rayas pintadas sobre una cara. Ni reciben luz horneada, ni tapan, ni se miden, ni se exportan. */
export const DIBUJOS = new Set(['junta', 'lamas', 'sombra']);
const SIN_LUZ = new Set(['vidrio', 'espejo', ...DIBUJOS]), DE_PLANTA = new Set(['tronco', 'hoja']);

/** Lista, en orden fijo, las cartas (caras grandes) y los vértices sueltos de cada mapa. */
export function repartir(piezas) {
  const r = Object.fromEntries(Object.keys(PLANOS).map((k) => [k, { cartas: [], sueltos: [], n: 0 }]));
  for (const p of [...piezas.filter((q) => !DE_PLANTA.has(q.mat)), ...piezas.filter((q) => DE_PLANTA.has(q.mat))]) { // la planta, al final: si no se descarga, los demás no cambian de número
    const a = r[ATLAS[p.capa]]; p.luz = null;
    if (!a || p.emite || SIN_LUZ.has(p.mat)) continue;
    const n = p.pos.length / 3, libre = new Uint8Array(n).fill(1);
    p.luz = { carta: new Int32Array(n).fill(-1), esquina: new Uint8Array(n), suelto: new Int32Array(n).fill(-1) };
    for (const c of p.cartas) { // cuatro esquinas o, en los paños de los muros oblicuos, los vértices que diga la carta con su sitio en ella
      for (let k = 0; k < (c.vertices?.length ?? 4); k++) { const i = c.vertices?.[k] ?? c.v + k; p.luz.carta[i] = a.cartas.length; if (c.uv) (p.luz.uv ??= [])[i] = c.uv[k]; else p.luz.esquina[i] = k; libre[i] = 0; }
      a.cartas.push({ ...c, pieza: p });
    }
    for (let i = 0; i < n; i++) if (libre[i]) { p.luz.suelto[i] = a.n++; a.sueltos.push(p, i); }
  }
  return r;
}

/** Coloca las cartas en un cuadrado. Devuelve Uint16Array [x, y, ancho, alto | girada << 15] por carta. */
export function empaquetar(cartas, { lado, dens }) {
  const M = 2, medir = (k) => cartas.map((c, i) => { let w = Math.max(2, Math.ceil(c.w * dens * c.dens * k)), h = Math.max(2, Math.ceil(c.h * dens * c.dens * k)); const g = h > w; if (g) [w, h] = [h, w]; return { i, w: Math.min(w, lado - 2 * M), h: Math.min(h, lado - 2 * M), g }; });
  const colocar = (k) => {
    const l = medir(k).sort((a, b) => b.h - a.h || b.w - a.w || a.i - b.i), baldas = []; let y = 0;
    for (const c of l) {
      const W = c.w + 2 * M, H = c.h + 2 * M; let b = baldas.find((q) => q.x + W <= lado && q.h >= H);
      if (!b) { if (y + H > lado) return null; b = { x: 0, y, h: H }; y += H; baldas.push(b); }
      c.x = b.x + M; c.y = b.y + M; b.x += W;
    }
    return l;
  };
  let a = 0.02, b = 1.6, bien = colocar(a); if (!bien) throw new Error('No caben las cartas en el mapa de luz');
  for (let k = 0; k < 18; k++) { const m = (a + b) / 2, l = colocar(m); if (l) { a = m; bien = l; } else b = m; }
  const r = new Uint16Array(cartas.length * 4); for (const c of bien) r.set([c.x, c.y, c.w, c.h | (c.g ? 32768 : 0)], c.i * 4);
  r.escala = a * dens; return r;
}

const ESQ = [[0, 0], [1, 0], [1, 1], [0, 1]];
/** uv de una esquina de carta. borde: 0.5 = centro del primer texel (para dibujar), 0 = borde (para hornear). */
export function uvCarta(sitio, carta, esquina, lado, borde = 0.5) {
  const x = sitio[carta * 4], y = sitio[carta * 4 + 1], w = sitio[carta * 4 + 2], hh = sitio[carta * 4 + 3], h = hh & 32767, g = hh >> 15;
  let [u, v] = Array.isArray(esquina) ? esquina : ESQ[esquina]; if (g) [u, v] = [v, u];
  return [(x + borde + u * (w - 2 * borde)) / lado, (y + borde + v * (h - 2 * borde)) / lado];
}

/**
 * Funde piezas por clave y pasa a ejes de Three.js. Devuelve Map clave → atributos en Float32Array.
 * luces: { atlas: { sitio, sueltos: Uint8Array ×3 } } o null.
 */
export function fundir(piezas, clave) {
  const g = new Map();
  for (const p of piezas) { const k = clave(p); if (k === null) continue; if (!g.has(k)) g.set(k, { piezas: [], nv: 0, ni: 0 }); const q = g.get(k); q.piezas.push(p); q.nv += p.pos.length / 3; q.ni += p.idx.length; }
  for (const q of g.values()) {
    const { nv, ni } = q; Object.assign(q, { position: new Float32Array(nv * 3), normal: new Float32Array(nv * 3), uv: new Float32Array(nv * 2), color: new Float32Array(nv * 3), brillo: new Float32Array(nv * 2), index: nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni) });
    let v = 0, t = 0;
    for (const p of q.piezas) {
      p.base = v; const n = p.pos.length / 3, P = p.pos, N = p.nor;
      for (let i = 0; i < n; i++) {
        q.position.set([P[i * 3], P[i * 3 + 2], P[i * 3 + 1]], (v + i) * 3); q.normal.set([N[i * 3], N[i * 3 + 2], N[i * 3 + 1]], (v + i) * 3);
        q.color.set(p.col, (v + i) * 3); q.brillo[(v + i) * 2] = p.r; q.brillo[(v + i) * 2 + 1] = p.m; q.uv[(v + i) * 2] = p.uv[i * 2]; q.uv[(v + i) * 2 + 1] = p.uv[i * 2 + 1];
      }
      const A = q.position, B = q.normal;
      for (let i = 0; i < p.idx.length; i += 3) { // sentido de giro según la normal
        const a = (v + p.idx[i]) * 3, b = (v + p.idx[i + 1]) * 3, c = (v + p.idx[i + 2]) * 3;
        const ux = A[b] - A[a], uy = A[b + 1] - A[a + 1], uz = A[b + 2] - A[a + 2], wx = A[c] - A[a], wy = A[c + 1] - A[a + 1], wz = A[c + 2] - A[a + 2];
        const s = (uy * wz - uz * wy) * (B[a] + B[b] + B[c]) + (uz * wx - ux * wz) * (B[a + 1] + B[b + 1] + B[c + 1]) + (ux * wy - uy * wx) * (B[a + 2] + B[b + 2] + B[c + 2]);
        q.index[t++] = a / 3; q.index[t++] = (s < 0 ? c : b) / 3; q.index[t++] = (s < 0 ? b : c) / 3;
      }
      v += n;
    }
  }
  return g;
}
