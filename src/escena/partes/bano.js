// Baños: bañera con mampara, mampara de ducha, inodoro de tapa redonda y toallero. Mismos ejes que la cocina.
import { CROMO, LOZA, contorno, cara, pintar, cristal } from './piezas.js';
import { mezcla } from '../obra.js';

const PERFIL = ['liso', '#c3c5c6', 0.28, 0.9];

/** Grifería de bañera en la pared del lado a = 0: cuerpo, caño, mando y teleducha con su flexo. */
function griferiaBanera(o, b, z) {
  o.con(...CROMO); const f = 0.055;
  for (const s of [-1, 1]) { o.cilindro([0, b + s * 0.075, z], [0.008, b + s * 0.075, z], 0.03, 0.03, 20); o.cilindro([0, b + s * 0.075, z], [f, b + s * 0.075, z], 0.013, 0.013, 12); }
  o.cilindro([f, b - 0.1, z], [f, b + 0.1, z], 0.02, 0.02, 18); o.tubo([[f, b, z - 0.01], [f + 0.05, b, z - 0.03], [f + 0.12, b, z - 0.035], [f + 0.125, b, z - 0.055]], 0.013, 12, { suave: 1 });
  o.cilindro([f, b, z + 0.015], [f, b, z + 0.045], 0.019, 0.017, 18); o.redonda([f - 0.01, b - 0.009, z + 0.043], [f + 0.085, b + 0.009, z + 0.054], 0.004);
  // teleducha apoyada en la grifería, con el flexo colgando
  o.cilindro([f + 0.005, b - 0.115, z + 0.02], [f + 0.075, b - 0.115, z + 0.065], 0.0095, 0.012, 10); o.cilindro([f + 0.07, b - 0.115, z + 0.074], [f + 0.092, b - 0.115, z + 0.05], 0.03, 0.036, 20);
  const c = []; for (let k = 0; k <= 14; k++) { const t = k / 14; c.push([f - 0.01 + 0.03 * Math.sin(Math.PI * t), b + 0.06 - 0.175 * t, z - 0.015 + 0.035 * t - 0.3 * Math.sin(Math.PI * t)]); }
  o.con('liso', '#c6c8ca', 0.3, 1); o.tubo(c, 0.0065, 7);
}

/** Bañera encastrada: faldón alicatado, borde esmaltado y vaso. `griferia` y `mampara.lado` dicen el lado visto de frente. */
export function banera(o, q, { piso, W, D, H }) {
  const n = o.detalle ? 7 : 2, rb = 0.032, z = H, C = (m, k, c, r) => contorno(m[0], W - m[1], k[0], D - k[1], c, r, n);
  const izq = (q.griferia ?? 'izquierda') === 'izquierda', lado = (fn) => (izq ? fn() : o.local([W, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], fn));
  pintar(o, piso, q.acabado ?? 'azulejo', 0.35); o.caja([0, 0, 0], [W, D - 0.006, H - rb], { sin: ['-b', '-c', '+c'], veta: 'c', uvDe: [0, 0] });
  o.con(...LOZA); o.anillos([C([0, 0], [0, 0], H - rb, 0.008), C([0, 0], [0, 0], H - 0.006, 0.01), C([0.004, 0.004], [0.004, 0.004], H, 0.01)], { tapas: [false, false] });
  lado(() => { // vaso: pared casi recta en los pies (grifo) y tumbada en la cabecera
    const f = [[0, 0, 0], [0.006, 0.006, 0.008], [0.016, 0.03, 0.06], [0.05, 0.14, 0.62], [0.075, 0.2, 0.88], [0.12, 0.26, 0.975], [0.2, 0.34, 1]], hondo = Math.min(0.4, H - 0.1);
    const filas = f.map(([p, c, h], k) => C([0.085 + p, 0.085 + c], [0.06 + p * 0.75, 0.06 + p * 0.75], z - h * hondo, 0.14 - k * 0.006)), m = filas[0].length;
    cara(o, C([0.004, 0.004], [0.004, 0.004], H, 0.01), filas[0]); const pz = filas.at(-1)[0][2], ce = filas.at(-1).reduce((s, v) => [s[0] + v[0] / m, s[1] + v[1] / m, pz - 0.006], [0, 0, 0]); filas.push(filas.at(-1).map((v) => mezcla(v, ce, 0.5)), filas.at(-1).map(() => ce));
    o.rejilla(m, filas.length - 1, (i, j) => filas[j][i % m], { cierraU: true, fuera: [0, 0, 1] });
    o.con(...CROMO); o.torno([0.36, D / 2, pz - 0.004], [[0, 0.004], [0.026, 0.003], [0.032, 0]], 20); o.cilindro([0.112, D / 2, z - 0.13], [0.124, D / 2, z - 0.133], 0.03, 0.028, 20); // desagüe y rebosadero
    griferiaBanera(o, D / 2, z + 0.17);
  });
  if (!q.mampara) return;
  const m = q.mampara, L = Math.min(m.ancho ?? 0.8, W), A = m.alto ?? 1.4, hojas = m.hojas ?? 1, w = (L - 0.035) / hojas, b = D - 0.035;
  (m.lado ?? q.griferia ?? 'izquierda') === 'izquierda' ? hoja() : o.local([W, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], hoja);
  function hoja() { // poste a la pared y hojas que pliegan hacia dentro
    o.con(...PERFIL); o.caja([0, b - 0.014, z + 0.002], [0.016, b + 0.014, z + A], { sin: ['-a'] }); o.cilindro([0.026, b, z + 0.002], [0.026, b, z + A], 0.011, 0.011, 14);
    for (let k = 0; k < hojas; k++) {
      const a = 0.035 + k * w; cristal(o, a + 0.002, a + w - 0.002, b, z + 0.014, z + A - 0.004);
      o.con('liso', '#cfd4d3', 0.35); o.caja([a + 0.002, b - 0.004, z + 0.003], [a + w - 0.002, b + 0.004, z + 0.015]); // junta de goma
      if (k) { o.con(...PERFIL); o.cilindro([a, b, z + 0.01], [a, b, z + A - 0.004], 0.008, 0.008, 12); }
    }
    o.con('liso', '#3a3c3d', 0.3, 0.8); o.caja([L - 0.1, b - 0.012, z + A - 0.022], [L - 0.065, b + 0.012, z + A + 0.006]);
  }
}

/** Mampara de ducha. Corredera: una hoja fija y otra que corre detrás, colgada de una guía cromada. */
export function mampara(o, q, { W, D, H }) {
  const c = D / 2, t = 0.022;
  if (q.tipoHoja === 'fija') { // un solo paño con perfil a la pared y tirante
    o.con(...PERFIL); o.caja([0, c - 0.012, 0], [0.02, c + 0.012, H], { sin: ['-c'] }); cristal(o, 0.02, W, c, 0.004, H - 0.002);
    o.con(...CROMO); o.cilindro([W - 0.12, c, H - 0.012], [W - 0.12, Math.max(-0.9, c - (q.tirante ?? 0.7)), H - 0.012], 0.008, 0.008, 10); o.caja([W - 0.14, c - 0.012, H - 0.03], [W - 0.1, c + 0.012, H + 0.003]); return;
  }
  const izq = q.fija === 'izquierda', corre = q.apertura ?? 0, w = (W - 2 * t) / 2 + 0.03, alto = H - 0.062;
  const montar = () => { // hoja fija a la derecha, la que corre a la izquierda
    o.con('liso', '#d0d2d3', 0.16, 1); o.redonda([0, 0.002, H - 0.065], [W, D - 0.002, H], 0.004, { seg: 1, paso: 9 }); o.con(...PERFIL); o.caja([0, c - 0.018, 0], [W, c + 0.018, 0.016], { sin: ['-c'] });
    for (const a of [0, W - t]) o.caja([a, c - 0.016, 0.016], [a + t, c + 0.016, H - 0.065], { sin: ['-c', '+c'] });
    const bf = c + 0.01, bc = c - 0.01; cristal(o, W - t - w, W - t, bf, 0.016, alto); o.con(...PERFIL); o.caja([W - t - w - 0.006, bf - 0.006, 0.016], [W - t - w + 0.008, bf + 0.006, alto], { sin: ['-c', '+c'] });
    const a = t + 0.004 + corre * (W - 2 * t - w - 0.008), z = 1.02, l = 0.13; cristal(o, a, a + w, bc, 0.022, alto + 0.01);
    for (const x of [a, a + w - 0.012]) { o.con(...PERFIL); o.caja([x, bc - 0.005, 0.022], [x + 0.012, bc + 0.005, alto], { sin: ['-c', '+c'] }); }
    for (const s of [1, -1]) { o.con(...CROMO); const b0 = s > 0 ? bc + 0.003 : bc - 0.003, b1 = b0 + s * 0.03, x = a + 0.06; o.redonda([x - 0.009, Math.min(b1, b1 + s * 0.01), z - l], [x + 0.009, Math.max(b1, b1 + s * 0.01), z + l], 0.004, { seg: 1, paso: 9 }); for (const k of [-0.09, 0.09]) o.cilindro([x, b0, z + k], [x, b1, z + k], 0.007, 0.007, 10, { tapas: false }); }
  };
  izq ? o.local([W, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], montar) : montar();
}

/** Inodoro de tanque bajo con taza y tapa de frente redondo. */
export function inodoroRedondo(o, { W, D, H }) {
  const c = W / 2, n = 40, t = 0.17; o.con(...LOZA);
  // contorno en D: trasera recta con esquinas suaves y frente de media elipse
  const de = (b0, b1, w, z, e = 2.3) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI, s = Math.sin(a), k = Math.cos(a), m = b0 + (b1 - b0) * 0.42, p = s > 0 ? e : 6; return [c + (w / 2) * Math.sign(k) * Math.abs(k) ** (2 / p), m + (s > 0 ? b1 - m : m - b0) * Math.sign(s) * Math.abs(s) ** (2 / p), z]; });
  o.anillos([de(0.02, D * 0.76, W * 0.62, 0), de(0.02, D * 0.76, W * 0.6, 0.06), de(0.02, D * 0.8, W * 0.66, 0.2), de(0.02, D * 0.93, W * 0.88, 0.32), de(0.02, D * 0.985, W * 0.97, 0.385), de(0.024, D * 0.98, W * 0.95, 0.397)]);
  o.con('liso', '#f5f5f3', 0.16); const tapa = (z, m) => de(t + 0.012 + m, D - m, W - 2 * m, z);
  o.anillos([tapa(0.399, 0.005), tapa(0.404, 0), tapa(0.413, 0), tapa(0.416, 0.003)]); o.anillos([tapa(0.419, 0.003), tapa(0.424, 0), tapa(0.434, 0.001), tapa(0.44, 0.007), tapa(0.443, 0.03)]);
  o.con(...CROMO); for (const s of [-1, 1]) o.cilindro([c + s * 0.075 - 0.014, t + 0.012, 0.412], [c + s * 0.075 + 0.014, t + 0.012, 0.412], 0.011, 0.011, 12);
  o.con(...LOZA); o.redonda([0.006, 0, 0.36], [W - 0.006, 0.162, H - 0.036], 0.018, { paso: 0.2 }); o.redonda([0, 0, H - 0.037], [W, 0.168, H - 0.004], 0.008, { seg: 2 });
  o.con(...CROMO); o.torno([c, 0.084, H - 0.0045], [[0.03, 0], [0.03, 0.003], [0.026, 0.0045], [0, 0.0045]], 24); o.con('liso', '#8b8d8e', 0.3, 1); o.caja([c - 0.0008, 0.058, H - 0.0001], [c + 0.0008, 0.11, H + 0.0004], { sin: ['-c'] });
}

/** Toallero de barra con dos placas cuadradas. */
export function barra(o, { W, D, H }) {
  const k = Math.min(0.022, H / 2, W / 6), z = H / 2, r = Math.min(0.007, D / 4), b = D - r; o.con(...CROMO);
  for (const a of [k, W - k]) { o.redonda([a - k, 0, z - k], [a + k, 0.009, z + k], 0.002, { seg: 1, paso: 9 }); o.cilindro([a, 0.008, z], [a, b, z], r, r, 10); }
  o.cilindro([k - r, b, z], [W - k + r, b, z], r, r, 12);
}
