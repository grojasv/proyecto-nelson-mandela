// Galería y balcones: pantalla de lamas, toldo recogido, máquina de clima, caldera, lavadora y barandilla de vidrio.
import { CROMO, NEGRO, aro, mando, placaPlana } from './piezas.js';

const BLANCO = ['liso', '#f1f1ef', 0.35], ANTRACITA = '#30353a';

/** Pantalla de lamas horizontales entre dos perfiles. Cada lama, una caja inclinada sin testeros. */
export function celosiaLamas(o, q, { col, W, D, H }) {
  const p = Math.min(0.05, W / 4), paso = q.paso ?? 0.05, n = Math.floor((H - 0.02) / paso), hex = q.acabado ? col : ANTRACITA; o.con('liso', hex, 0.42, 0.35);
  for (const a of [0, W - p]) o.caja([a, 0, 0], [a + p, D, H]);
  const m = Math.max(0, Math.ceil(W / 0.9) - 1), f = D * 0.3; for (let k = 1; k <= m; k++) o.caja([(k * W) / (m + 1) - 0.02, 0.002, 0.004], [(k * W) / (m + 1) + 0.02, f, H - 0.004], { sin: ['-c', '+c'] }); // montantes de detrás
  for (let k = 0; k < n; k++) o.inclinado([0, D * 0.62, (k + 0.5) * paso + (H - n * paso) / 2], -0.35, () => o.caja([p, -D * 0.3, -0.008], [W - p, D * 0.3, 0.008], { sin: ['-a', '+a'] }));
}

/** Toldo de brazos recogido: lona enrollada, barra de carga y los brazos plegados contra el rollo. */
export function toldo(o, q, { col, piso, W, D, H }) {
  const hex = piso.datos.acabados.antracita?.color ?? ANTRACITA, n = Math.max(2, Math.round(W / 2.6) + 1), r = Math.min(H * 0.27, D * 0.27), bt = r + 0.03, zt = H - r - 0.015, bb = D - 0.03, zb = zt - r * 0.5, e = 0.05;
  o.con('lino', q.acabado ? col : '#d8d0c3', 0.9); o.cilindro([0.03, bt, zt], [W - 0.03, bt, zt], r, r, 20);
  o.quad([[0.06, bt + r * 0.6, zt - r * 0.8], [W - 0.06, bt + r * 0.6, zt - r * 0.8], [W - 0.06, bb - 0.01, zb], [0.06, bb - 0.01, zb]], [0, -0.3, -0.954], [[0, 0], [W, 0], [W, 0.1], [0, 0.1]]); // el trozo de lona que llega a la barra
  o.con('liso', hex, 0.42, 0.35); o.redonda([0.03, bb - 0.025, zb - 0.035], [W - 0.03, D, zb + 0.035], 0.01, { seg: 1, paso: 0.6 });
  for (let k = 0; k < n; k++) { // soportes, y de cada uno sale un brazo doblado
    const a = Math.min(Math.max((k * W) / (n - 1), e / 2), W - e / 2); o.redonda([a - e / 2, 0, zt - r - 0.03], [a + e / 2, bt + r * 0.5, H], 0.008, { seg: 1, paso: 9 });
    const s = k < n / 2 ? 1 : -1, L = Math.min(1.05, (W / (n - 1)) * 0.46), z = zt - r - 0.022, v = [a + s * L, bb - 0.055, z];
    o.tubo([[a, bt * 0.8, z], v], 0.015, 6); o.tubo([v, [a + s * 0.12, bb - 0.02, zb - 0.02]], 0.013, 6); o.cilindro([v[0], v[1], z - 0.02], [v[0], v[1], z + 0.02], 0.019, 0.019, 10);
  }
}

/** Unidad exterior de clima. La rejilla del ventilador es el frente; por detrás y por un lado se ve la batería. `colgado`: altura del forjado del que cuelga. */
export function climaExterior(o, q, { W, D, H }) {
  const n = q.ventiladores ?? (H > 1.1 ? 2 : 1), ca = W * 0.42, R = Math.min(W * 0.36, (H / n) * 0.43), b0 = 0.02, b1 = D - 0.014;
  o.con('liso', '#ebe8e0', 0.45); o.redonda([0, b0, 0.03], [W, b1, H], 0.014, { seg: 2, paso: 9 }); o.con('liso', '#3b3d3e', 0.6); for (const a of [0.1, W - 0.16]) o.caja([a, 0.03, 0], [a + 0.06, D - 0.03, 0.032]);
  for (let k = 0; k < n; k++) { // boca con aros y radios
    const c = 0.03 + ((H - 0.03) * (k + 0.5)) / n; o.con('liso', '#191a1b', 0.8); aro(o, ca, c, b1 + 0.001, R, 0, 36); o.con('liso', '#55585a', 0.6); aro(o, ca, c, b1 + 0.003, R * 0.2, 0, 20);
    o.con('liso', '#dedbd3', 0.5); for (let i = 1; i <= 6; i++) aro(o, ca, c, b1 + 0.009, (R * (i + 0.9)) / 6.9, (R * (i + 0.9)) / 6.9 - 0.006, 36);
    for (let i = 0; i < 8; i++) { const t = (i * Math.PI) / 4, u = [Math.cos(t), Math.sin(t)], w = 0.003, p = (r, s) => [ca + u[0] * r - u[1] * s, b1 + 0.0095, c + u[1] * r + u[0] * s]; o.quad([p(R * 0.2, -w), p(R, -w), p(R, w), p(R * 0.2, w)], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); }
  }
  o.con('liso', '#d8d5cc', 0.5); o.caja([W - 0.15, b1, 0.05], [W - 0.148, b1 + 0.001, H - 0.02], { sin: ['-b'] });
  // batería de aletas: trasera y lado izquierdo, tras una rejilla de alambre o ranuras
  o.con('liso', '#5b4a37', 0.8); o.quad([[0.04, b0 - 0.001, 0.07], [W - 0.18, b0 - 0.001, 0.07], [W - 0.18, b0 - 0.001, H - 0.05], [0.04, b0 - 0.001, H - 0.05]], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  o.con('liso', '#d9d2c3', 0.5); const nx = Math.round((W - 0.22) / 0.1), nz = Math.round((H - 0.12) / 0.1); for (let i = 0; i <= nx; i++) { const a = 0.04 + ((W - 0.22) * i) / nx; o.caja([a - 0.002, b0 - 0.012, 0.06], [a + 0.002, b0 - 0.008, H - 0.04], { sin: ['-c', '+c', '+b'] }); } for (let j = 0; j <= nz; j++) { const c = 0.07 + ((H - 0.12) * j) / nz; o.caja([0.035, b0 - 0.013, c - 0.002], [W - 0.175, b0 - 0.009, c + 0.002], { sin: ['-a', '+a', '+b'] }); }
  o.con('liso', '#4c4032', 0.8); const m = Math.max(4, Math.round((H - 0.12) / 0.088)), dz = (H - 0.12) / m, f = (D - 0.11) / 2; for (let j = 0; j < m; j++) for (const k of [0, 1]) { const y = 0.05 + k * (f + 0.012), c = 0.07 + j * dz; o.quad([[-0.0006, y, c], [-0.0006, y + f - 0.012, c], [-0.0006, y + f - 0.012, c + dz - 0.02], [-0.0006, y, c + dz - 0.02]], [-1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); }
  if (q.colgado) { const t = q.colgado - q.z[0]; o.con('liso', '#4a3f38', 0.6, 0.4); for (const a of [0.13, W - 0.13]) { for (const b of [0.004, D + 0.006]) o.cilindro([a, b, -0.02], [a, b, t], 0.005, 0.005, 6, { tapas: false }); o.caja([a - 0.02, -0.01, -0.03], [a + 0.02, D + 0.02, 0]); } }
}

/** Caldera mural con salida de humos por arriba y tubos por debajo. */
export function caldera(o, q, { W, D, H }) {
  o.con(...BLANCO); o.redonda([0, 0, 0], [W, D, H], 0.016, { seg: 2, paso: 9 }); o.con('liso', '#d5d6d5', 0.5); o.caja([0.004, D - 0.03, -0.001], [W - 0.004, D - 0.028, H + 0.0006]);
  o.con('liso', '#1c1e20', 0.25); o.redonda([W * 0.56, D - 0.001, 0.05], [W * 0.78, D + 0.002, 0.23], 0.002, { seg: 1, paso: 9 }); o.con('liso', '#9bb7c0', 0.4, 0, 0.3); o.caja([W * 0.6, D + 0.002, 0.17], [W * 0.74, D + 0.0025, 0.205], { sin: ['-b'] }); mando(o, W * 0.67, D + 0.002, 0.1, 0.016, 0.012);
  const s = q.salida ?? 0.14; o.con('liso', '#c9cac8', 0.4, 0.5); o.cilindro([W / 2, D * 0.45, H], [W / 2, D * 0.45, H + s], 0.05, 0.05, 20, { tapas: false }); o.cilindro([W / 2, D * 0.45, H], [W / 2, D * 0.45, H + 0.03], 0.062, 0.062, 20);
  o.con('liso', '#a98d6c', 0.5, 0.6); [0.2, 0.36, 0.5, 0.64, 0.8].forEach((k, i) => { const a = W * k, l = 0.1 + (i % 2) * 0.05; o.tubo([[a, D * 0.45, 0], [a, D * 0.45, -l], [a, D * 0.1, -l - 0.05], [a, 0.004, -l - 0.05]], 0.009, 8); });
}

/** Lavadora de carga frontal. */
export function lavadora(o, q, { W, D, H }) {
  const zp = H - 0.13, c = (zp + 0.09) / 2 + 0.03, R = Math.min(W * 0.36, 0.215), a = W / 2; o.con(...BLANCO);
  o.redonda([0, 0, 0.012], [W, D - 0.012, H - 0.022], 0.008, { seg: 1, paso: 9 }); o.redonda([0, 0, H - 0.02], [W, D - 0.006, H], 0.006, { seg: 1, paso: 9 }); o.redonda([0.002, D - 0.02, zp], [W - 0.002, D, H - 0.022], 0.006, { seg: 1, paso: 9 });
  o.con('liso', '#d4d5d4', 0.5); o.caja([0.004, D - 0.012, 0.085], [W - 0.004, D - 0.0112, 0.088], { sin: ['-b'] }); o.caja([0.19, D, zp + 0.01], [0.192, D + 0.0006, H - 0.03], { sin: ['-b'] });
  o.con('liso', '#232527', 0.4); o.caja([W - 0.2, D, zp + 0.028], [W - 0.05, D + 0.001, zp + 0.082], { sin: ['-b'] }); mando(o, a + 0.02, D, zp + 0.055, 0.025, 0.02, ['liso', '#dcdddc', 0.35]); o.con('liso', '#9a9c9c', 0.5); for (let k = 0; k < 4; k++) o.caja([a - 0.09, D, zp + 0.03 + k * 0.015], [a - 0.045, D + 0.0006, zp + 0.034 + k * 0.015], { sin: ['-b'] });
  const torno = (perfil, seg) => o.local([a, D - 0.012, c], [1, 0, 0], [0, 0, 1], [0, 1, 0], () => o.torno([0, 0, 0], perfil, seg)); // puerta: aro negro y ojo de buey
  o.con('liso', '#17181a', 0.25); torno([[R, 0], [R, 0.022], [R - 0.012, 0.034], [R * 0.74, 0.034], [R * 0.7, 0.026]], 40); o.con(...NEGRO); torno([[R * 0.71, 0.026], [R * 0.5, 0.034], [0, 0.04]], 32); o.con(...CROMO); torno([[R + 0.004, 0], [R + 0.004, 0.004], [R - 0.002, 0.005]], 40);
}

/** Barandilla de vidrio de suelo a pasamanos: tubo redondo, montantes con su base y un paño entero por tramo. */
export function barandillaVidrio(o, L, w, H, hex) {
  const n = Math.max(1, Math.round(L / 1.2)), m = w / 2, r = 0.028, p = 0.02; o.con('liso', hex, 0.4, 0.45);
  o.cilindro([0, m, H - r], [L, m, H - r], r, r, 14); o.caja([0, m - 0.012, 0.05], [L, m + 0.012, 0.075], { sin: ['-a', '+a'] });
  for (let k = 0; k <= n; k++) { const a = Math.min(Math.max((k * L) / n, 0.045), L - 0.045); o.caja([a - p, m - p, 0.05], [a + p, m + p, H - 2 * r + 0.004], { sin: ['-c', '+c'] }); o.caja([a - 0.045, m - 0.045, 0], [a + 0.045, m + 0.045, 0.06], { sin: ['-c'] }); }
  for (let k = 0; k < n; k++) { const a0 = (k ? (k * L) / n : 0.045) + p + 0.008, a1 = (k === n - 1 ? L - 0.045 : ((k + 1) * L) / n) - p - 0.008; o.con('vidrio', '#e8f2ee', 0.05); placaPlana(o, a0, a1, 0.075, H - 2 * r - 0.03, m); o.con('liso', '#a9bdb5', 0.25); o.caja([a0, m - 0.004, H - 2 * r - 0.032], [a1, m + 0.004, H - 2 * r - 0.03]); }
}
