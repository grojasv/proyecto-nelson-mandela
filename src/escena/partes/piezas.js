// Piezas que se repiten en lo fijo: frentes, zócalos, senos, tapas con hueco y sombras de contacto.
import { SOMBRA } from '../obra.js';

export const INOX = ['liso', '#b4b6b6', 0.34, 1], CROMO = ['liso', '#d4d6d8', 0.12, 1], ALU = ['liso', '#b6b8b9', 0.45, 0.55]; // aluminio satinado: ni espejo ni negro donde refleja poco
export const NEGRO = ['liso', '#0b0c0e', 0.06], LOZA = ['liso', '#f3f3f1', 0.12];
export const J = 0.0015; // media junta entre frentes

/** Frente de mueble con cantos matados y juntas. */
export const frente = (o, a0, a1, b0, b1, z0, z1, r = 0.0015) => o.redonda([a0 + J, b0, z0 + J], [a1 - J, b1, z1 - J], r, { paso: 9, seg: 1 });

/** Contorno de rectángulo con las esquinas redondeadas. */
export function contorno(a0, a1, b0, b1, z, r, n = 6) {
  const c = []; r = Math.max(0.0005, Math.min(r, (a1 - a0) / 2 - 1e-4, (b1 - b0) / 2 - 1e-4));
  for (let q = 0; q < 4; q++) for (let k = 0; k <= n; k++) { const t = (q + k / n) * (Math.PI / 2), [x, y] = [[a1 - r, b1 - r], [a0 + r, b1 - r], [a0 + r, b0 + r], [a1 - r, b0 + r]][q]; c.push([x + r * Math.cos(t), y + r * Math.sin(t), z]); }
  return c;
}
/** Seno con paredes casi verticales y fondo con leve caída al desagüe. */
export function cuenco(o, a0, a1, b0, b1, z, hondo, radio = 0.05) {
  const n = o.detalle ? 6 : 2, f = [[0, 0], [0.002, 0.004], [0.007, 0.012], [0.011, 0.35], [0.016, 0.7], [0.026, 0.9], [0.045, 0.975], [0.075, 0.99], [null, 1]];
  const filas = f.map(([m, h]) => { const y = z - (h < 0.013 ? h : h * hondo); if (m === null) return contorno((a0 + a1) / 2 - 0.02, (a0 + a1) / 2 + 0.02, (b0 + b1) / 2 - 0.02, (b0 + b1) / 2 + 0.02, y, 0.0199, n); return contorno(a0 + m, a1 - m, b0 + m, b1 - m, y, Math.max(radio - m * 0.5, 0.012), n); });
  const m = filas[0].length; filas.push(filas.at(-1).map((_, i, l) => l.reduce((s, v) => [s[0] + v[0] / m, s[1] + v[1] / m, s[2] + v[2] / m], [0, 0, 0])));
  o.rejilla(m, filas.length - 1, (i, j) => filas[j][i % m], { cierraU: true, fuera: [0, 0, 1] });
}
/** Plancha horizontal rectangular con un hueco redondeado. */
export function plancha(o, [a0, b0, a1, b1], [h0, k0, h1, k1], z, radio) {
  const d = contorno(h0, h1, k0, k1, z, radio, o.detalle ? 6 : 2), m = d.length, ca = (h0 + h1) / 2, cb = (k0 + k1) / 2;
  const f = d.map(([x, y]) => { const u = (x - ca) / ((h1 - h0) / 2), v = (y - cb) / ((k1 - k0) / 2), k = Math.max(Math.abs(u), Math.abs(v)); return [ca + (u / k) * (u > 0 ? a1 - ca : ca - a0), cb + (v / k) * (v > 0 ? b1 - cb : cb - b0), z]; });
  o.rejilla(m, 1, (i, j) => (j ? f : d)[i % m], { cierraU: true, normal: () => [0, 0, 1] });
}
/** Tapa plana rectangular con un hueco rectangular (encimeras). */
export function tapaConHueco(o, [a0, b0], [a1, b1], [h0, k0], [h1, k1], z) {
  const q = (x0, y0, x1, y1) => o.quad([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, 1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
  q(a0, b0, h0, b1); q(h1, b0, a1, b1); q(h0, b0, h1, k0); q(h0, k1, h1, b1);
}

/** Zócalo de aluminio de los muebles que no llegan al suelo. */
export const zocalo = (o, q, W, D) => { o.con(...ALU); o.caja([0, 0, -q.z[0]], [W, D - 0.05, 0], { sin: ['-b', '-c', '+c'] }); };
/** Anillo plano entre dos contornos; sin el segundo, se cierra en el centro. */
export function cara(o, fuera, dentro) {
  const n = fuera.length, m = fuera.reduce((s, v) => [s[0] + v[0] / n, s[1] + v[1] / n, v[2]], [0, 0, 0]);
  return o.rejilla(n, 1, (i, j) => (j ? (dentro ? dentro[i % n] : m) : fuera[i % n]), { cierraU: true, normal: () => [0, 0, 1], uv: () => [0, 0] });
}

/** Sombra de contacto alrededor de una placa pegada a la pared (medio ancho a, medio alto c), algo caída porque la luz viene de arriba. */
export function sombra(o, a, c, m = 0.014) {
  const A = a + m, C = c + m, u = SOMBRA / 2, v = 0.0005; o.con('sombra', '#0c0c0e', 1);
  // cuatro franjas y el centro, para que el degradado mida lo mismo en todos los lados
  const X = [-A, -a, a, A], Z = [-C, -c, c, C], U = [0, 0.5 - u, 0.5 + u, 1];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== 1 || j !== 1) o.quad([[X[i], v, Z[j] - 0.003], [X[i + 1], v, Z[j] - 0.003], [X[i + 1], v, Z[j + 1] - 0.003], [X[i], v, Z[j + 1] - 0.003]], [0, 1, 0], [[U[i], U[j]], [U[i + 1], U[j]], [U[i + 1], U[j + 1]], [U[i], U[j + 1]]]);
}

/** Ejes vistos de frente: a crece siempre hacia la derecha de quien mira el objeto. */
export const deFrente = (o, q, W, fn) => (['sur', 'oeste'].includes(q.frente) ? fn() : o.local([W, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], fn));
/** Acabado de los datos: con su textura (propia o la que diga `textura`) o liso. */
export function pintar(o, piso, clave, r, hex = '#f4f4f2') {
  const a = piso.datos.acabados[clave]; return a && (a.textura || a.pieza || a.lama) ? o.con(clave, '#ffffff', r) : o.con('liso', a?.color ?? hex, r);
}
/** Tirador de barra con dos apoyos. [a, c] es su centro en el frente, que está en b. */
export function tirador(o, a, b, c, largo, vertical) {
  const k = largo / 2, r = 0.006, f = b + 0.032, p = (t, y) => (vertical ? [a, y, c + t] : [a + t, y, c]);
  o.con('liso', '#b9b8b4', 0.32, 1); o.cilindro(p(-k, f), p(k, f), r, r, 10);
  for (const t of [-k * 0.72, k * 0.72]) o.cilindro(p(t, b), p(t, f), 0.0045, 0.0045, 8, { tapas: false });
}
/** Cara plana mirando al frente, en b. */
export const placaPlana = (o, a0, a1, c0, c1, b, opc) => o.quad([[a0, b, c0], [a1, b, c0], [a1, b, c1], [a0, b, c1]], [0, 1, 0], [[a0, c0], [a1, c0], [a1, c1], [a0, c1]], opc);
/** Disco o anillo plano mirando al frente. */
export const aro = (o, a, c, b, r1, r0 = 0, seg = 32) => o.rejilla(o.detalle ? seg : seg / 2, 1, (i, j, n = o.detalle ? seg : seg / 2) => { const t = (i / n) * 2 * Math.PI, r = j ? r1 : r0; return [a + r * Math.cos(t), b, c + r * Math.sin(t)]; }, { cierraU: true, normal: () => [0, 1, 0], uv: () => [0, 0] });
/** Mando giratorio: cilindro con el canto matado y su raya. */
export function mando(o, a, b, c, r = 0.02, fondo = 0.022, acabado = INOX) {
  o.con(...acabado); o.cilindro([a, b, c], [a, b + fondo, c], r, r * 0.93, 24); o.con('liso', '#2a2b2c', 0.5); o.caja([a - 0.0012, b + fondo, c + r * 0.25], [a + 0.0012, b + fondo + 0.0005, c + r * 0.8], { sin: ['-b'] });
}
/** Vidrio suelto, con sus cantos verdosos. En ejes a (ancho) y c (alto). */
export function cristal(o, a0, a1, b, c0, c1) {
  o.con('vidrio', '#e8f2ee', 0.05); placaPlana(o, a0, a1, c0, c1, b); o.con('liso', '#a9bdb5', 0.25); const g = 0.003;
  o.caja([a0 - 0.0005, b - g, c0], [a0 + 0.002, b + g, c1]); o.caja([a1 - 0.002, b - g, c0], [a1 + 0.0005, b + g, c1]); o.caja([a0, b - g, c1 - 0.002], [a1, b + g, c1]);
}
