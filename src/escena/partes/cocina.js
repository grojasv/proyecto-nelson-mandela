// Cocina de frentes lisos con tiradores de barra y sus aparatos. a = ancho (hacia la derecha de quien mira), b = de la trasera al frente, c = alto.
import { INOX, CROMO, NEGRO, frente, contorno, cuenco, zocalo, cara, pintar, tirador, placaPlana, mando } from './piezas.js';

const OSCURO = ['liso', '#232426', 0.5], G = 0.019; // grueso de los frentes
/** Puerta con su tirador vertical. mano: lado del tirador. arriba: cerca del canto alto (bajos) o del bajo (altos). */
function puerta(o, pinta, a0, a1, b, z0, z1, mano, arriba) {
  pinta(); frente(o, a0, a1, b - G, b, z0, z1);
  const l = Math.min(0.26, (z1 - z0) * 0.5), c = arriba ? z1 - 0.055 - l / 2 : z0 + 0.055 + l / 2;
  tirador(o, mano === 'izquierda' ? a0 + 0.045 : a1 - 0.045, b, c, l, true);
}
/** Reparte el ancho en hojas; las parejas abren desde el centro. */
function puertas(o, pinta, q, W, b, z0, z1, arriba) {
  const n = q.hojas ?? 1; for (let k = 0; k < n; k++) puerta(o, pinta, (k * W) / n, ((k + 1) * W) / n, b, z0, z1, n > 1 ? (k % 2 ? 'izquierda' : 'derecha') : q.mano ?? 'derecha', arriba);
}

/** Mueble bajo con tirador de barra. */
export function bajoDeBarra(o, q, { piso, W, D, H }) {
  const pinta = () => pintar(o, piso, q.acabado, 0.45), cajon = (z0, z1) => { pinta(); frente(o, 0, W, D - G, D, z0, z1); tirador(o, W / 2, D, z0 + (z1 - z0) * 0.68, Math.min(0.24, W * 0.5), false); };
  pinta(); o.caja([0, 0, 0], [W, D - G - 0.001, H], { sin: ['-b', '+c'] }); if (q.z[0] > 0.02) zocalo(o, q, W, D);
  const r = q.reparto ?? 'una puerta', n = { 'dos cajones': 2, 'tres cajones': 3 }[r];
  if (n) for (let k = 0; k < n; k++) cajon((k * H) / n, ((k + 1) * H) / n);
  else if (r === 'cajón y puerta') { puertas(o, pinta, q, W, D, 0, H - 0.17, true); cajon(H - 0.17, H); }
  else if (r === 'ciego') { pinta(); frente(o, 0, W, D - G, D, 0, H); }
  else puertas(o, pinta, q, W, D, 0, H, true);
}
export function altoDeBarra(o, q, { piso, W, D, H }) {
  const pinta = () => pintar(o, piso, q.acabado, 0.45);
  pinta(); o.caja([0, 0, 0], [W, D - G - 0.001, H], { sin: ['-b', '+c'] });
  if (q.reparto === 'ciego') { pinta(); frente(o, 0, W, D - G, D, 0, H); } else puertas(o, pinta, q, W, D, 0, H, false);
}

/** Seno de acero metido por debajo de la encimera (el canto del hueco lo dibuja ella). */
export function senoBajoEncimera(o, { W, D, H }) {
  const n = o.detalle ? 6 : 2, aro = (m, z) => contorno(-m, W + m, -m, D + m, z, 0.045 + m, n);
  o.con('liso', '#a9abab', 0.3, 1); cara(o, aro(0.012, H - 0.03), aro(0, H - 0.03)); cuenco(o, 0, W, 0, D, H - 0.03, H - 0.034, 0.045);
  o.con(...CROMO); o.torno([W / 2, D / 2, 0.006], [[0, 0.004], [0.03, 0.003], [0.042, 0.001], [0.045, -0.004]], 24);
}
/** Canto redondeado del hueco de la encimera, y las cuatro esquinas que le faltan al hueco recto. */
export function bordeDeHueco(o, a0, a1, b0, b1, z, r = 0.045, grueso = 0.03) {
  const n = o.detalle ? 6 : 2, c = contorno(a0, a1, b0, b1, z, r, n), m = c.length;
  o.rejilla(m, 1, (i, j) => { const q = c[i % m]; return [q[0], q[1], z - j * grueso]; }, { cierraU: true, normal: (i, j, v) => { const q = c[i % m], e = [(a0 + a1) / 2 - q[0], (b0 + b1) / 2 - q[1]]; return v[0] * e[0] + v[1] * e[1] < 0 ? v.map((k) => -k) : v; } });
  [[a1, b1], [a0, b1], [a0, b0], [a1, b0]].forEach((e, k) => { const p = o.pieza(), i0 = o._v(p, [...e, z], [0, 0, 1], e[0], e[1]); for (let i = 0; i <= n; i++) { const q = c[k * (n + 1) + i]; o._v(p, q, [0, 0, 1], q[0], q[1]); } for (let i = 0; i < n; i++) p.idx.push(i0, i0 + 1 + i, i0 + 2 + i); });
}
/** Grifo de caño alto: cuerpo cromado, muelle negro y cabezal colgado. */
export function grifoAlto(o, { W, D, H }) {
  const a = W / 2, b = 0.03, R = Math.min(0.1, (D - 0.05) / 2), z = H - R, arco = [];
  o.con(...CROMO); o.torno([a, b, 0], [[0.027, 0], [0.026, 0.006], [0.02, 0.01], [0.02, 0.1], [0.013, 0.108], [0.013, 0.13]], 20); o.cilindro([a, b, 0.065], [a + 0.06, b, 0.085], 0.006, 0.005, 10);
  o.con('liso', '#161718', 0.55); for (let k = 0; k <= 8; k++) { const t = (k / 8) * Math.PI; arco.push([a, b + R - R * Math.cos(t), z + R * Math.sin(t)]); }
  o.tubo([[a, b, 0.12], [a, b, z * 0.6], ...arco, [a, b + 2 * R, z - 0.03]], 0.011, 10);
  o.con(...CROMO); o.cilindro([a, b + 2 * R, z - 0.03], [a, b + 2 * R, z - 0.12], 0.015, 0.018, 16); o.cilindro([a, b, z - 0.06], [a, b + 2 * R - 0.016, z - 0.06], 0.005, 0.005, 8);
}

/** Campana decorativa: faldón fino, pirámide y chimenea hasta el techo. */
export function campana(o, q, { W, D, H }) {
  const h0 = 0.045, h1 = h0 + Math.min(0.24, H * 0.4), w = Math.min(q.chimenea ?? 0.26, W), f = Math.min(0.24, D * 0.55), a0 = (W - w) / 2, a1 = (W + w) / 2;
  o.con(...INOX); o.caja([0, 0, 0], [W, D, h0], { sin: ['-b', '-c', '+c'] });
  // cuatro faldones: el trasero va contra la pared y no se ve
  const S = [[0, 0], [W, 0], [W, D], [0, D]], T = [[a0, 0], [a1, 0], [a1, f], [a0, f]];
  for (const k of [1, 2, 3]) { const m = (k + 1) % 4, p = [[...S[k], h0], [...S[m], h0], [...T[m], h1], [...T[k], h1]], u = p[1].map((v, i) => v - p[0][i]), v = p[3].map((x, i) => x - p[0][i]); let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) * (n[2] < 0 ? -1 : 1); n = n.map((x) => x / l); o.quad(p, n, p.map((x) => [x[0], x[1] + x[2]])); }
  o.caja([a0, 0, h1], [a1, f, H], { sin: ['-b', '-c'] });
  o.con('liso', '#9b9d9d', 0.4, 1); o.caja([a0 - 0.0008, 0, h1 + (H - h1) * 0.55], [a1 + 0.0008, f + 0.0008, h1 + (H - h1) * 0.55 + 0.0025], { sin: ['-b', '-c', '+c'] }); // solape de las dos piezas de la chimenea
  // por debajo: marco, filtros y dos luces
  o.con('liso', '#8c8e8e', 0.5, 0.8); o.caja([0.002, 0.002, 0.012], [W - 0.002, D - 0.002, 0.014], { sin: ['+c', '-a', '+a', '-b', '+b'] });
  o.con('liso', '#5d5f60', 0.55, 0.7); const n = Math.max(2, Math.round(W / 0.33)); for (let k = 0; k < n; k++) o.caja([0.05 + (k * (W - 0.1)) / n + 0.004, 0.05, 0.01], [0.05 + ((k + 1) * (W - 0.1)) / n - 0.004, D - 0.12, 0.012], { sin: ['+c'] });
  o.con('liso', '#2b2c2d', 0.4); for (let k = 0; k < 5; k++) o.caja([W / 2 - 0.055 + k * 0.024, D, 0.016], [W / 2 - 0.041 + k * 0.024, D + 0.0015, 0.029], { sin: ['-b'] });
}

/** Frigorífico combi: nevera arriba, congelador abajo, tirador fresado en el canto. */
export function frigorifico(o, q, { piso, W, D, H }) {
  const zc = Math.min(H * 0.38, 0.72), g = 0.055, metal = () => (q.acabado && q.acabado !== 'acero' ? pintar(o, piso, q.acabado, 0.35) : o.con('liso', '#8f9090', 0.36, 0.9));
  o.con('liso', '#77797a', 0.5, 0.3); o.caja([0.002, 0, 0.02], [W - 0.002, D - g - 0.006, H], { sin: ['-b', '-c'] });
  o.con(...OSCURO); o.caja([0.006, 0.02, 0], [W - 0.006, D - g - 0.02, 0.06], { sin: ['-b', '-c'] }); o.caja([0.008, D - g - 0.007, 0.05], [W - 0.008, D - g, H - 0.004], { sin: ['-b'] }); // burlete
  const izq = q.mano === 'izquierda';
  for (const [z0, z1] of [[0.05, zc - 0.004], [zc + 0.004, H]]) {
    metal(); o.redonda([0, D - g, z0], [W, D, z1], 0.008, { seg: 2, paso: 9 });
    o.con('liso', '#1b1c1d', 0.5); const a = izq ? 0.02 : W - 0.032, z = z0 > zc ? [z0 + 0.06, Math.min(z0 + 0.5, z1 - 0.06)] : [z1 - 0.38, z1 - 0.06]; o.redonda([a, D - 0.004, z[0]], [a + 0.012, D + 0.0006, z[1]], 0.003, { seg: 1, paso: 9 });
  }
}

/** Frente de horno: panel de mandos y puerta de vidrio negro con barra. */
function frenteHorno(o, W, b, z0, z1) {
  const zp = z1 - 0.115;
  o.con('liso', '#8e8d8b', 0.3, 1); frente(o, 0.003, W - 0.003, b - 0.02, b, zp, z1, 0.002);
  for (const a of [0.11, 0.2, W - 0.1]) mando(o, a, b, (zp + z1) / 2, 0.02, 0.024);
  o.con('liso', '#08090a', 0.1); o.caja([W / 2 - 0.03, b, zp + 0.035], [W / 2 + 0.1, b + 0.001, z1 - 0.035], { sin: ['-b'] });
  o.con(...NEGRO); frente(o, 0.003, W - 0.003, b - 0.02, b + 0.004, z0, zp, 0.002); o.con('liso', '#050506', 0.15); placaPlana(o, 0.08, W - 0.08, z0 + 0.09, zp - 0.12, b + 0.0045);
  o.con(...INOX); const zt = zp - 0.045, n = 8, arco = []; for (let k = 0; k <= n; k++) { const u = k / n; arco.push([0.05 + u * (W - 0.1), b + 0.04 + 0.014 * (1 - (2 * u - 1) ** 2), zt]); } o.tubo(arco, 0.009, 10);
  for (const a of [0.06, W - 0.06]) o.cilindro([a, b, zt], [a, b + 0.042, zt], 0.007, 0.007, 8, { tapas: false });
}
/** Microondas encastrado: marco de acero, ventana a la izquierda y mandos a la derecha. */
function frenteMicroondas(o, W, b, z0, z1) {
  o.con('liso', '#8e8d8b', 0.3, 1); frente(o, 0.003, W - 0.003, b - 0.02, b, z0, z1, 0.002);
  const m = 0.035, am = W - 0.15; o.con(...NEGRO); o.redonda([m, b, z0 + m], [W - m, b + 0.004, z1 - m], 0.003, { seg: 1, paso: 9 });
  o.con('liso', '#050506', 0.2); placaPlana(o, m + 0.04, am - 0.03, z0 + m + 0.045, z1 - m - 0.045, b + 0.0045); o.con('liso', '#3b3d3f', 0.4); o.caja([am, b + 0.004, z0 + m + 0.004], [am + 0.002, b + 0.0045, z1 - m - 0.004], { sin: ['-b'] });
  const a = (am + W - m) / 2; mando(o, a, b + 0.004, z0 + m + 0.16, 0.019, 0.02); o.con('liso', '#8fb6bd', 0.4, 0, 0.35); o.caja([a - 0.026, b + 0.004, z1 - m - 0.055], [a + 0.026, b + 0.0045, z1 - m - 0.035], { sin: ['-b'] });
  o.con('liso', '#55585a', 0.4); for (let k = 0; k < 3; k++) o.caja([a - 0.022, b + 0.004, z0 + m + 0.03 + k * 0.03], [a + 0.022, b + 0.0045, z0 + m + 0.045 + k * 0.03], { sin: ['-b'] });
}
/** Columna de horno y microondas: puerta abajo, rejilla de ventilación y puerta arriba. */
export function torreHorno(o, q, { piso, W, D, H }) {
  const pinta = () => pintar(o, piso, q.acabado, 0.45), zs = q.zocalo ?? 0.1, z1 = q.zHorno ?? 0.8, z2 = z1 + 0.595, z3 = z2 + 0.39, z4 = z3 + 0.075;
  pinta(); o.caja([0, 0, zs], [W, D - G - 0.002, H], { sin: ['-b', '-c', '+c'] }); o.local([0, 0, zs], [1, 0, 0], [0, 1, 0], [0, 0, 1], () => zocalo(o, { z: [zs] }, W, D));
  puerta(o, pinta, 0, W, D, zs, z1 - 0.003, q.mano ?? 'izquierda', true); frenteHorno(o, W, D, z1, z2 - 0.002); frenteMicroondas(o, W, D, z2 + 0.002, z3);
  o.con(...OSCURO); placaPlana(o, 0.003, W - 0.003, z3, z4, D - 0.016); o.con(...INOX); for (let k = 0; k < 4; k++) o.caja([0.003, D - 0.016, z3 + 0.006 + k * 0.0175], [W - 0.003, D, z3 + 0.016 + k * 0.0175], { sin: ['-b'] });
  if (H - z4 > 0.12) puerta(o, pinta, 0, W, D, z4, H, q.mano ?? 'izquierda', false);
}

/** Lavavajillas de acero bajo encimera, con asa hundida en el panel. */
export function lavavajillas(o, q, { W, D, H }) {
  const zp = H - 0.125, zs = 0.1, a = W / 2, acero = ['liso', '#a9a9a7', 0.34, 1];
  o.con('liso', '#8b8d8e', 0.5, 0.4); o.caja([0.002, 0, 0], [W - 0.002, D - 0.05, H - 0.004], { sin: ['-b', '-c', '+c'] });
  o.con('liso', '#7f8182', 0.45, 0.6); o.caja([0.002, D - 0.05, 0.01], [W - 0.002, D - 0.03, zs], { sin: ['-b', '-c'] });
  o.con(...acero); o.redonda([0.002, D - 0.05, zs + 0.003], [W - 0.002, D - 0.002, zp - 0.002], 0.004, { seg: 1, paso: 9 }); o.redonda([0.002, D - 0.05, zp + 0.002], [W - 0.002, D, H - 0.004], 0.004, { seg: 1, paso: 9 });
  // asa: cuña oscura con su labio
  o.con('liso', '#3a3b3c', 0.5, 0.5); { const s = [[a - 0.13, zp + 0.075], [a + 0.13, zp + 0.075], [a + 0.1, zp + 0.03], [a - 0.1, zp + 0.03]], p = s.map(([x, z]) => [x, D + 0.0006, z]); o.quad(p, [0, 1, 0], s); }
  o.con(...acero); o.redonda([a - 0.115, D - 0.004, zp + 0.024], [a + 0.115, D + 0.004, zp + 0.034], 0.003, { seg: 1, paso: 9 });
  o.con('liso', '#4b4d4e', 0.5); for (let k = 0; k < 4; k++) o.caja([0.07 + k * 0.022, D, zp + 0.05], [0.082 + k * 0.022, D + 0.0008, zp + 0.058], { sin: ['-b'] }); for (let k = 0; k < 6; k++) o.caja([W - 0.17 + k * 0.02, D, zp + 0.055], [W - 0.164 + k * 0.02, D + 0.0008, zp + 0.061], { sin: ['-b'] });
}
