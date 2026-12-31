// Lo fijo: cocina, baños, armario empotrado, cuadros, terraza, y los puntos de luz, enchufes y rejillas.
import { anillo, direccion } from '../obra.js';

const INOX = ['liso', '#b4b6b6', 0.34, 1], CROMO = ['liso', '#d4d6d8', 0.12, 1], ALU = ['liso', '#a9abac', 0.4, 1];
const NEGRO = ['liso', '#0b0c0e', 0.06], LOZA = ['liso', '#f3f3f1', 0.12];
const J = 0.0015; // media junta entre frentes

/** Frente de mueble con cantos matados y juntas. */
const frente = (o, a0, a1, b0, b1, z0, z1, r = 0.0015) => o.redonda([a0 + J, b0, z0 + J], [a1 - J, b1, z1 - J], r, { paso: 9, seg: 1 });

/** Contorno de rectángulo con las esquinas redondeadas. */
function contorno(a0, a1, b0, b1, z, r, n = 6) {
  const c = []; r = Math.max(0.0005, Math.min(r, (a1 - a0) / 2 - 1e-4, (b1 - b0) / 2 - 1e-4));
  for (let q = 0; q < 4; q++) for (let k = 0; k <= n; k++) { const t = (q + k / n) * (Math.PI / 2), [x, y] = [[a1 - r, b1 - r], [a0 + r, b1 - r], [a0 + r, b0 + r], [a1 - r, b0 + r]][q]; c.push([x + r * Math.cos(t), y + r * Math.sin(t), z]); }
  return c;
}
/** Seno con paredes casi verticales y fondo con leve caída al desagüe. */
function cuenco(o, a0, a1, b0, b1, z, hondo, radio = 0.05) {
  const n = o.detalle ? 6 : 2, f = [[0, 0], [0.002, 0.004], [0.007, 0.012], [0.011, 0.35], [0.016, 0.7], [0.026, 0.9], [0.045, 0.975], [0.075, 0.99], [null, 1]];
  const filas = f.map(([m, h]) => { const y = z - (h < 0.013 ? h : h * hondo); if (m === null) return contorno((a0 + a1) / 2 - 0.02, (a0 + a1) / 2 + 0.02, (b0 + b1) / 2 - 0.02, (b0 + b1) / 2 + 0.02, y, 0.0199, n); return contorno(a0 + m, a1 - m, b0 + m, b1 - m, y, Math.max(radio - m * 0.5, 0.012), n); });
  const m = filas[0].length; filas.push(filas.at(-1).map((_, i, l) => l.reduce((s, v) => [s[0] + v[0] / m, s[1] + v[1] / m, s[2] + v[2] / m], [0, 0, 0])));
  o.rejilla(m, filas.length - 1, (i, j) => filas[j][i % m], { cierraU: true, fuera: [0, 0, 1] });
}
/** Plancha horizontal rectangular con un hueco redondeado. */
function plancha(o, [a0, b0, a1, b1], [h0, k0, h1, k1], z, radio) {
  const d = contorno(h0, h1, k0, k1, z, radio, o.detalle ? 6 : 2), m = d.length, ca = (h0 + h1) / 2, cb = (k0 + k1) / 2;
  const f = d.map(([x, y]) => { const u = (x - ca) / ((h1 - h0) / 2), v = (y - cb) / ((k1 - k0) / 2), k = Math.max(Math.abs(u), Math.abs(v)); return [ca + (u / k) * (u > 0 ? a1 - ca : ca - a0), cb + (v / k) * (v > 0 ? b1 - cb : cb - b0), z]; });
  o.rejilla(m, 1, (i, j) => (j ? f : d)[i % m], { cierraU: true, normal: () => [0, 0, 1] });
}
/** Tapa plana rectangular con un hueco rectangular (encimeras). */
function tapaConHueco(o, [a0, b0], [a1, b1], [h0, k0], [h1, k1], z) {
  const q = (x0, y0, x1, y1) => o.quad([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, 1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
  q(a0, b0, h0, b1); q(h1, b0, a1, b1); q(h0, b0, h1, k0); q(h0, k1, h1, b1);
}

const TIPOS = {
  muebleBajo(o, q, { col, W, D, H }) {
    const gola = 0.035;
    o.con('liso', col, 0.62); o.caja([0, 0, 0], [W, D - 0.055, H], { sin: ['-b', '+c'] });
    o.con('liso', '#2a2b2d', 0.6); o.caja([0, 0, -q.z[0]], [W, D - 0.07, 0], { sin: ['-b', '-c', '+c'] });
    o.con(...ALU); // gola: perfil de aluminio bajo la encimera
    o.caja([0, D - 0.055, H - gola - 0.018], [W, D - 0.052, H], { sin: ['-b', '-a', '+a'] }); o.caja([0, D - 0.052, H - 0.004], [W, D - 0.004, H - 0.001], { sin: ['-a', '+a'] });
    const alto = H - gola, r = { 'tres cajones': [0.42, 0.29, 0.29], 'dos cajones': [0.5, 0.5] }[q.reparto] ?? [1];
    let z = 0;
    r.forEach((f, i) => {
      const h = f * alto; o.con('liso', col, 0.62);
      frente(o, 0, W, D - 0.019, D, z, z + h - (i < r.length - 1 ? 0.022 : 0)); // el canto superior deja la uña
      if (i < r.length - 1) { o.con(...ALU); o.caja([0, D - 0.055, z + h - 0.03], [W, D - 0.045, z + h + 0.01], { sin: ['-a', '+a', '-b'] }); }
      z += h;
    });
  },
  muebleAlto(o, q, { col, W, D, H }) {
    o.con('liso', col, 0.62); o.caja([0, 0, 0.002], [W, D - 0.02, H], { sin: ['-b', '+c'] });
    if (q.reparto === 'microondas') {
      const h = 0.39;
      o.con('liso', '#141517', 0.35); frente(o, 0, W, D - 0.02, D, 0, h);
      o.con(...NEGRO); o.redonda([0.03, D, 0.03], [W - 0.13, D + 0.004, h - 0.03], 0.002, { seg: 1, paso: 9 });
      o.con('liso', '#1d1f22', 0.2); o.redonda([W - 0.12, D, 0.03], [W - 0.03, D + 0.004, h - 0.03], 0.002, { seg: 1, paso: 9 });
      o.con(...ALU); o.cilindro([W - 0.075, D + 0.004, 0.12], [W - 0.075, D + 0.018, 0.12], 0.02, 0.019, 24);
      o.con('liso', '#6fc3d6', 0.4, 0, 0.5); o.caja([W - 0.1, D + 0.004, 0.29], [W - 0.05, D + 0.0046, 0.31]);
      o.con('liso', col, 0.62); frente(o, 0, W, D - 0.019, D, h, H);
    } else { o.con('liso', col, 0.62); frente(o, 0, W, D - 0.019, D, 0, H); }
  },
  columna(o, q, { col, W, D, H }) {
    o.con('liso', col, 0.62); o.caja([0, 0, 0], [W, D - 0.02, H], { sin: ['-b', '-c', '+c'] });
    const zs = [0.1, 0.835];
    // el fondo de la columna sobresale de los bajos: frente partido en puertas
    const n = Math.max(1, Math.round(W / 0.6)), w = W / n;
    for (let i = 0; i < n; i++) { frente(o, i * w, (i + 1) * w, D - 0.019, D, zs[0], zs[1]); frente(o, i * w, (i + 1) * w, D - 0.019, D, 0.87, H); }
    o.con(...ALU); o.caja([0, D - 0.05, 0.83], [W, D - 0.018, 0.875], { sin: ['-b', '-a', '+a'] });
    o.con('liso', '#2a2b2d', 0.6); o.caja([0, D - 0.0205, 0], [W, D - 0.0195, 0.1], { sin: ['-b', '-c'] });
  },
  huecoAparato(o, q, { W, D, H }) {
    o.con('liso', '#eeeeec', 0.5);
    o.caja([0, 0.02, 0], [0.004, D - 0.03, H], { sin: ['-a', '-c', '+c'] }); o.caja([W - 0.004, 0.02, 0], [W, D - 0.03, H], { sin: ['+a', '-c', '+c'] });
    o.con('liso', '#f1f0ec', 0.9); o.caja([0.004, 0, 0], [W - 0.004, 0.02, H], { sin: ['-a', '+a', '-b', '-c', '+c'] });
    o.con(...ALU); o.caja([0, D - 0.055, H - 0.05], [W, D - 0.05, H], { sin: ['-a', '+a'] });
    // toma de agua y desagüe a la vista
    o.con('liso', '#e8e8e6', 0.4); o.redonda([W * 0.62, 0.02, 0.38], [W * 0.62 + 0.08, 0.03, 0.46], 0.004);
    o.con(...CROMO); o.cilindro([W * 0.3, 0.02, 0.42], [W * 0.3, 0.06, 0.42], 0.012, 0.012, 12); o.cilindro([W * 0.3, 0.05, 0.42], [W * 0.3, 0.05, 0.46], 0.016, 0.016, 10);
  },
  horno(o, q, { W, D, H, piso }) {
    const col = piso.datos.acabados.antracita.color, h = 0.595, z1 = H - 0.02, z0 = z1 - h;
    o.con('liso', col, 0.62); o.caja([0, 0, 0], [W, D - 0.02, H], { sin: ['-b', '+c'] });
    o.con('liso', '#2a2b2d', 0.6); o.caja([0, 0, -q.z[0]], [W, D - 0.07, 0], { sin: ['-b', '-c', '+c'] });
    o.con('liso', col, 0.62); frente(o, 0, W, D - 0.019, D, 0, z0 - 0.003);
    o.con(...ALU); o.caja([0, D - 0.02, z1], [W, D - 0.015, H], { sin: ['-b', '-a', '+a'] });
    o.con(...INOX); frente(o, 0.002, W - 0.002, D - 0.02, D, z1 - 0.115, z1, 0.002); frente(o, 0.002, W - 0.002, D - 0.02, D, z0, z0 + 0.05, 0.002);
    o.con(...NEGRO); frente(o, 0.002, W - 0.002, D - 0.02, D + 0.004, z0 + 0.05, z1 - 0.118, 0.002);
    o.con('liso', '#050506', 0.15); o.redonda([0.09, D + 0.004, z0 + 0.13], [W - 0.09, D + 0.0046, z1 - 0.22], 0.0003, { seg: 1, paso: 9 });
    o.con(...INOX); const zt = z1 - 0.165;
    o.cilindro([0.05, D + 0.045, zt], [W - 0.05, D + 0.045, zt], 0.0085, 0.0085, 14);
    for (const a of [0.085, W - 0.085]) o.cilindro([a, D, zt], [a, D + 0.045, zt], 0.007, 0.007, 10);
    for (const a of [0.1, W - 0.1]) { o.cilindro([a, D, z1 - 0.057], [a, D + 0.022, z1 - 0.057], 0.021, 0.019, 24); }
    o.con(...NEGRO); o.redonda([W / 2 - 0.075, D, z1 - 0.078], [W / 2 + 0.075, D + 0.002, z1 - 0.036], 0.001, { seg: 1, paso: 9 });
    o.con('liso', '#d8e6ea', 0.4, 0, 0.7); for (const k of [-0.028, -0.014, 0.008, 0.022]) o.caja([W / 2 + k, D + 0.002, z1 - 0.065], [W / 2 + k + 0.006, D + 0.0024, z1 - 0.05]);
  },
  encimera(o, q, { col, piso, W, D, H }) {
    const f = piso.datos.equipamiento.find((k) => k.tipo === 'fregadero' && k.caja[0] >= q.caja[0] && k.caja[2] <= q.caja[2] && k.caja[1] >= q.caja[1]);
    o.con('liso', col, 0.28);
    if (!f) { o.caja([0, 0, 0], [W, D, H], { sin: ['-b'] }); return; }
    o.caja([0, 0, 0], [W, D, H], { sin: ['-b', '+c'] });
    // en ejes locales (a = x o su espejo): el hueco del fregadero
    const a0 = f.caja[0] - q.caja[0], a1 = f.caja[2] - q.caja[0], b0 = q.caja[3] - f.caja[3], b1 = q.caja[3] - f.caja[1];
    tapaConHueco(o, [0, 0], [W, D], [a0, b0], [a1, b1], H);
  },
  frente(o, q, { col }) { o.con('liso', col, 0.28); o.caja([q.caja[0], q.caja[1], q.z[0]], [q.caja[2], q.caja[3], q.z[1]], { sin: ['-c'] }); return true; },
  placa(o, q, { W, D, H }) {
    o.con(...NEGRO); o.redonda([0, 0, 0], [W, D, H], 0.003, { seg: 2, paso: 0.2 });
    o.con('liso', '#5d6064', 0.3);
    for (const [a, b, r] of [[0.24, 0.27, 0.1], [0.24, 0.73, 0.075], [0.76, 0.27, 0.075], [0.76, 0.7, 0.1]]) o.rejilla(40, 1, (i, j) => { const t = (i / 40) * 6.28318, k = r - j * 0.0018; return [a * W + k * Math.cos(t), b * D + k * Math.sin(t), H + 0.0004]; }, { cierraU: true, fuera: [0, 0, 1] });
    for (let k = 0; k < 6; k++) o.caja([W / 2 - 0.09 + k * 0.034, D - 0.035, H + 0.0002], [W / 2 - 0.08 + k * 0.034, D - 0.03, H + 0.0005]);
  },
  fregadero(o, q, { W, D, H }) {
    o.con('liso', '#c3c5c5', 0.26, 1);
    const r = 0.014; // aro sobre la encimera
    plancha(o, [-r, -r, W + r, D + r], [0.004, 0.004, W - 0.004, D - 0.004], H + 0.0015, 0.05);
    for (const [a, b] of [[[-r, -r], [W + r, -r + 0.001]], [[-r, D + r - 0.001], [W + r, D + r]], [[-r, -r], [-r + 0.001, D + r]], [[W + r - 0.001, -r], [W + r, D + r]]]) o.caja([a[0], a[1], H - 0.001], [b[0], b[1], H + 0.0014], { sin: ['-c', '+c'] });
    cuenco(o, 0.004, W - 0.004, 0.004, D - 0.004, H + 0.0015, H - 0.004, 0.05);
    o.con(...CROMO); o.torno([W / 2, D / 2, 0.006], [[0, 0.004], [0.03, 0.003], [0.042, 0.001], [0.045, -0.004]], 28);
  },
  grifo(o, q, { W, D, H }) { // caño alto en arco hacia el frente
    const a = W / 2, b = 0.03; o.con(...CROMO);
    o.torno([a, b, 0], [[0.026, 0], [0.026, 0.006], [0.021, 0.01], [0.021, 0.085], [0.012, 0.095]], 24);
    const R = 0.09, c = []; for (let k = 0; k <= 12; k++) { const t = Math.PI * (1 - k / 12); c.push([a, b + R + R * Math.cos(t), H - R - 0.012 + R * Math.sin(t)]); }
    o.tubo([[a, b, 0.09], ...c, [a, b + 2 * R, H - R - 0.05]], 0.0105, 14);
    o.cilindro([a, b + 2 * R, H - R - 0.05], [a, b + 2 * R, H - R - 0.075], 0.0125, 0.012, 14);
    o.tubo([[a + 0.02, b, 0.06], [a + 0.045, b, 0.07], [a + 0.075, b + 0.005, 0.1]], 0.0055, 8);
  },
  armarioEmpotrado(o, q, { col, W, D, H, piso }) {
    const arriba = piso.espacio.get('armario')?.techo.z ?? piso.techoEn((q.caja[0] + q.caja[2]) / 2, (q.caja[1] + q.caja[3]) / 2), w = W / q.hojas;
    o.con('liso', col, 0.42);
    for (let i = 0; i < q.hojas; i++) frente(o, i * w, (i + 1) * w, D - 0.022, D - 0.002, 0.012, H - 0.003, 0.002);
    o.con('liso', '#8c8b88', 0.8); o.caja([0, D - 0.035, 0], [W, D - 0.03, H], { sin: ['-b', '-a', '+a'] }); // fondo de las juntas
    if (arriba > H) { o.con('liso', piso.datos.acabados.blanco.color, 0.9); o.caja([0, D - 0.03, H], [W, D - 0.001, arriba], { sin: ['-a', '+a', '-b', '+c'] }); }
    o.con('liso', '#c4c6c6', 0.25, 1);
    for (let i = 0; i < q.hojas; i++) { const a = i % 2 ? i * w + 0.04 : (i + 1) * w - 0.04; o.local([a, D - 0.002, 1.02], [1, 0, 0], [0, 0, 1], [0, 1, 0], () => o.torno([0, 0, 0], [[0.005, 0], [0.005, 0.012], [0.0125, 0.016], [0.0125, 0.024], [0.01, 0.027], [0, 0.027]], 18)); }
  },
  lavabo(o, q, { col, W, D, H }) {
    const zT = H - 0.12, brillo = q.acabado === 'antracita' ? 0.5 : 0.12;
    o.con('liso', col, brillo); o.caja([0.002, 0, 0], [W - 0.002, D - 0.022, zT], { sin: ['-b'] });
    const h = zT / q.cajones;
    for (let k = 0; k < q.cajones; k++) { o.con('liso', col, brillo); frente(o, 0.002, W - 0.002, D - 0.021, D - 0.002, k * h, (k + 1) * h - 0.018, 0.002); o.con('liso', '#1f2022', 0.5); o.caja([0.004, D - 0.03, (k + 1) * h - 0.02], [W - 0.004, D - 0.022, (k + 1) * h], { sin: ['-b'] }); }
    // lavabo de una pieza con seno
    o.con(...LOZA); const m = 0.035, tr = 0.11, z = H, s = [m, tr, W - m, D - m];
    o.redonda([0, 0, zT], [W, D, z - 0.004], 0.004, { seg: 2, paso: 0.1, forma: (p, n) => (n[2] > 0.99 ? [p[0], p[1], zT + 0.004] : p) });
    plancha(o, [0.003, 0.003, W - 0.003, D - 0.003], s, z, 0.045); o.anillos([contorno(0, W, 0, D, z - 0.005, 0.004), contorno(0.0006, W - 0.0006, 0.0006, D - 0.0006, z - 0.002, 0.004), contorno(0.003, W - 0.003, 0.003, D - 0.003, z, 0.003)], { tapas: [false, false] });
    cuenco(o, s[0], s[2], s[1], s[3], z, 0.095, 0.045);
    o.con(...CROMO); o.torno([W / 2, (tr + D - m) / 2, z - 0.0955], [[0, 0.003], [0.02, 0.002], [0.023, 0]], 20);
    // grifo monomando
    const a = W / 2, b = 0.055; o.torno([a, b, z], [[0.024, 0], [0.022, 0.006], [0.02, 0.09], [0.021, 0.115], [0, 0.12]], 22);
    o.redonda([a - 0.013, b, z + 0.062], [a + 0.013, b + 0.125, z + 0.082], 0.006); o.redonda([a - 0.009, b - 0.012, z + 0.121], [a + 0.009, b + 0.08, z + 0.13], 0.004);
  },
  espejo(o, q, { W, D, H }) {
    const m = 0.022;
    o.con('liso', '#c9cbcc', 0.4, 1); o.caja([0, 0, 0], [W, D - 0.004, H], { sin: ['-b'] });
    if (q.luz) { o.con('liso', '#fffaf0', 0.5, 0, 5); for (const [a, b] of [[[0, 0], [W, m]], [[0, H - m], [W, H]], [[0, m], [m, H - m]], [[W - m, m], [W, H - m]]]) o.caja([a[0], D - 0.004, a[1]], [b[0], D, b[1]], { sin: ['-b'] }); }
    const k = q.luz ? m : 0; o.con('espejo', '#ffffff', 0.02, 1);
    o.quad([[k, D - 0.001, k], [W - k, D - 0.001, k], [W - k, D - 0.001, H - k], [k, D - 0.001, H - k]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  },
  inodoro(o, q, { W, D, H }) {
    const c = W / 2, n = 32; o.con(...LOZA);
    const seccion = (z, b0, b1, w, e = 2.6) => anillo(c, (b0 + b1) / 2, z, w / 2, (b1 - b0) / 2, n, e);
    o.anillos([seccion(0, 0.02, D * 0.8, W * 0.62, 4), seccion(0.03, 0.02, D * 0.8, W * 0.62, 4), seccion(0.2, 0.02, D * 0.84, W * 0.68, 3.4), seccion(0.32, 0.02, D * 0.96, W * 0.92, 2.8), seccion(0.385, 0.02, D * 0.99, W * 0.98, 2.7), seccion(0.395, 0.025, D * 0.985, W * 0.96, 2.7)]);
    // asiento y tapa bajada
    const t = 0.165; o.con('liso', '#f5f5f3', 0.18);
    o.anillos([seccion(0.397, t, D, W * 0.98), seccion(0.402, t - 0.002, D, W), seccion(0.412, t - 0.002, D, W), seccion(0.415, t, D - 0.003, W * 0.985)]);
    o.anillos([seccion(0.418, t, D - 0.002, W * 0.985), seccion(0.424, t - 0.002, D, W), seccion(0.436, t - 0.002, D, W), seccion(0.443, t + 0.004, D - 0.012, W * 0.95), seccion(0.446, t + 0.03, D - 0.05, W * 0.8)]);
    o.con(...LOZA); o.redonda([0.005, 0, 0.36], [W - 0.005, 0.165, H - 0.035], 0.02, { paso: 0.12 }); o.redonda([0, 0, H - 0.036], [W, 0.17, H - 0.006], 0.01);
    o.con(...CROMO); o.torno([c, 0.085, H - 0.007], [[0.024, 0], [0.024, 0.005], [0.021, 0.007], [0, 0.007]], 24);
  },
  platoDucha(o, q) { // en ejes del piso
    const [x0, y0, x1, y1] = q.caja, z = q.z[1], b = 0.012;
    o.con('liso', '#f0f0ee', 0.35); o.redonda([x0, y0, 0], [x1, y1, z], 0.006, { paso: 0.2, seg: 2, forma: (p) => { const d = Math.min(p[0] - x0, x1 - p[0], p[1] - y0, y1 - p[1]); return p[2] > z - 1e-4 && d > 0.02 ? [p[0], p[1], z - b] : p; } });
    const f = direccion(q.desague), s = 0.055, cx = f[0] ? (f[0] > 0 ? x1 - 0.14 : x0 + 0.14) : (x0 + x1) / 2, cy = f[1] ? (f[1] > 0 ? y1 - 0.14 : y0 + 0.14) : (y0 + y1) / 2;
    o.con(...INOX); o.redonda([cx - s, cy - s, z - b], [cx + s, cy + s, z - b + 0.004], 0.0015, { seg: 1, paso: 0.05 });
    o.con('liso', '#3a3c3d', 0.5, 1); for (let k = -2; k <= 2; k++) o.caja([cx - s * 0.7, cy + k * 0.018 - 0.003, z - b + 0.004], [cx + s * 0.7, cy + k * 0.018 + 0.003, z - b + 0.0045]);
    return true;
  },
  columnaDucha(o, q, { W, D, H }) {
    const a = W / 2, b = 0.05; o.con(...CROMO);
    // grifería a la altura de la mano
    o.cilindro([a - 0.085, b, 0.03], [a + 0.085, b, 0.03], 0.019, 0.019, 18);
    for (const s of [-1, 1]) { o.cilindro([a + s * 0.085, b, 0.03], [a + s * 0.12, b, 0.03], 0.022, 0.022, 20); o.cilindro([a + s * 0.07, 0, 0.03], [a + s * 0.07, b, 0.03], 0.013, 0.013, 12); o.cilindro([a + s * 0.07, 0, 0.03], [a + s * 0.07, 0.006, 0.03], 0.028, 0.028, 20); }
    if (q.rociador) {
      const R = 0.1, L = Math.max(D - R, 0.2), zc = H - 0.02, r = 0.05, c = []; for (let k = 0; k <= 6; k++) { const t = (k / 6) * (Math.PI / 2); c.push([a, b + r - r * Math.cos(t), zc - r + r * Math.sin(t)]); }
      o.tubo([[a, b, 0.045], ...c, [a, L, zc], [a, L, zc - 0.03]], 0.0105, 14);
      o.cilindro([a, 0, zc - 0.14], [a, b, zc - 0.14], 0.009, 0.009, 12);
      o.torno([a, L, zc - 0.055], [[0, 0], [R - 0.004, 0], [R, 0.003], [R, 0.008], [0.03, 0.014], [0.016, 0.03], [0, 0.03]], 36);
    } else { o.tubo([[a, b * 0.8, 0.12], [a, b * 0.8, H]], 0.0095, 12); for (const z of [0.16, H - 0.03]) { o.cilindro([a, 0, z], [a, b * 0.8, z], 0.011, 0.011, 12); } }
    // teleducha y flexo
    const zs = q.rociador ? H * 0.52 : H - 0.16, bb = q.rociador ? b : b * 0.8;
    o.redonda([a - 0.017, bb - 0.012, zs - 0.02], [a + 0.017, bb + 0.03, zs + 0.02], 0.006);
    const m = Math.min(D, 0.12) - 0.006;
    o.cilindro([a, bb + 0.024, zs - 0.08], [a, bb + 0.03, zs + 0.09], 0.0095, 0.012, 12); o.cilindro([a, bb + 0.024, zs + 0.1], [a, m, zs + 0.085], 0.04, 0.045, 28);
    const f = []; for (let k = 0; k <= 16; k++) { const t = k / 16; f.push([a + 0.08 * Math.sin(Math.PI * t), b + 0.02, 0.012 + (zs - 0.09) * t - 0.34 * Math.sin(Math.PI * t) * (1 - t * 0.55)]); }
    o.con('liso', '#c6c8ca', 0.3, 1); o.tubo(f, 0.0065, 8);
  },
  cuadroInstalaciones(o, q, { W, D, H }) {
    const w = H / q.puertas; o.con('liso', '#f0f0ee', 0.45); o.caja([0, 0, 0], [W, D * 0.55, H], { sin: ['-b'] });
    for (let k = 0; k < q.puertas; k++) {
      o.con('liso', '#f4f4f2', 0.4); o.redonda([0.012, D * 0.5, k * w + 0.012], [W - 0.012, D, (k + 1) * w - 0.012], 0.002, { seg: 1, paso: 9 });
      o.con('liso', '#c9c9c7', 0.5); o.cilindro([W - 0.035, D, k * w + w / 2], [W - 0.035, D + 0.002, k * w + w / 2], 0.009, 0.009, 16);
      for (let j = 0; j < 4; j++) o.caja([W / 2 - 0.05, D - 0.0002, k * w + w - 0.05 - j * 0.009], [W / 2 + 0.05, D + 0.0012, k * w + w - 0.0465 - j * 0.009]);
    }
  },
  murete(o, q, { col }) { const [x0, y0, x1, y1] = q.caja; o.con('liso', col, 0.9); o.caja([x0, y0, q.z[0]], [x1, y1, q.z[1] - 0.03], { sin: ['+c'] }); o.con('liso', '#c9c3b8', 0.8); o.caja([x0 - 0.01, y0 - 0.01, q.z[1] - 0.03], [x1 + 0.01, y1, q.z[1]]); return true; },
  losa(o, q, { col }) { const [x0, y0, x1, y1] = q.caja; o.con('liso', col, 0.9); o.caja([x0, y0, q.z[0]], [x1, y1, q.z[1]], { sin: ['+b'] }); return true; },
  barandilla(o, q, { col }) {
    const [x0, y0, x1, y1] = q.caja, enX = x1 - x0 > y1 - y0, L = enX ? x1 - x0 : y1 - y0, w = enX ? y1 - y0 : x1 - x0, H = q.z[1];
    o.local([x0, y0, 0], enX ? [1, 0, 0] : [0, 1, 0], enX ? [0, 1, 0] : [1, 0, 0], [0, 0, 1], () => {
      const n = Math.max(1, Math.round(L / 1.0)), m = w / 2; o.con('liso', col, 0.45, 0.6);
      o.redonda([0, 0, H - 0.04], [L, w, H], 0.004, { seg: 1, paso: 0.3 });
      for (let k = 0; k <= n; k++) { const a = Math.min(Math.max((k / n) * L, 0.02), L - 0.02); o.caja([a - 0.02, m - 0.012, -0.02], [a + 0.02, m + 0.012, H - 0.04], { sin: ['-c', '+c'] }); }
      for (const z of [0.09, 0.44]) o.caja([0.02, m - 0.01, z - 0.0125], [L - 0.02, m + 0.01, z + 0.0125]);
      for (let k = 0; k < n; k++) {
        const a0 = (k / n) * L + 0.03, a1 = ((k + 1) / n) * L - 0.03;
        o.con('malla', col, 0.5, 0.5); o.quad([[a0, m, 0.1], [a1, m, 0.1], [a1, m, 0.43], [a0, m, 0.43]], [0, 1, 0], [[a0, 0.1], [a1, 0.1], [a1, 0.43], [a0, 0.43]]);
        o.con('vidrio', '#e8f2ee', 0.05); o.quad([[a0, m, 0.47], [a1, m, 0.47], [a1, m, H - 0.06], [a0, m, H - 0.06]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        o.con('liso', col, 0.45, 0.6); for (const a of [a0 + 0.12, a1 - 0.12]) for (const z of [0.47, H - 0.06]) o.redonda([a - 0.02, m - 0.012, z - 0.02], [a + 0.02, m + 0.012, z + 0.02], 0.003, { seg: 1 });
      }
    });
    return true;
  },
};

const PUNTOS = {
  aplique(o, p) { // óvalo blanco con luz arriba y abajo
    const w = p.ancho / 2, h = 0.05, f = 0.085, nu = 24, nv = 10; o.con('liso', '#f5f4f0', 0.5);
    o.rejilla(nu, nv, (i, j) => { const t = (i / nu) * Math.PI, k = (j / nv) * 2 - 1, q = Math.sqrt(1 - (k * 0.82) ** 2); return [-w * Math.cos(t) * q, 0.004 + (f - 0.004) * Math.sin(t) * q, k * h]; }, { fuera: [0, 1, 0] });
    for (const s of [-1, 1]) o.rejilla(nu, 1, (i, j) => { const t = (i / nu) * Math.PI, q = Math.sqrt(1 - 0.82 ** 2) * (1 - j); return [-w * Math.cos(t) * q, 0.004 + (f - 0.004) * Math.sin(t) * q, s * h]; }, { normal: () => [0, 0, s] });
    o.caja([-w * 0.6, 0, -h * 0.9], [w * 0.6, 0.006, h * 0.9]);
  },
  plafon(o, p) { const r = p.ancho / 2; o.con('liso', '#f3f3f1', 0.5); o.torno([0, 0, 0], [[r * 0.94, 0], [r, 0.006], [r, 0.03], [r * 0.95, 0.036]], 40); o.con('liso', '#fff8ec', 0.5, 0, 4); o.torno([0, 0, 0], [[r * 0.95, 0.036], [r * 0.7, 0.044], [0, 0.046]], 40); },
  foco(o, p) { const r = p.ancho / 2; o.con('liso', '#f4f4f2', 0.4); o.torno([0, 0, 0], [[r, 0], [r, 0.003], [r * 0.72, 0.005], [r * 0.66, 0.001]], 32); o.con('liso', '#fff6e6', 0.5, 0, 9); o.torno([0, 0, 0], [[r * 0.66, 0.001], [0, 0.001]], 32); },
  rejilla(o, p) {
    const W = p.ancho, H = p.alto, m = 0.018, n = Math.round((H - 2 * m) / 0.0125); o.con('liso', '#f3f3f1', 0.45);
    for (const [a, b] of [[[-W / 2, -H / 2], [W / 2, -H / 2 + m]], [[-W / 2, H / 2 - m], [W / 2, H / 2]], [[-W / 2, -H / 2 + m], [-W / 2 + m, H / 2 - m]], [[W / 2 - m, -H / 2 + m], [W / 2, H / 2 - m]]]) o.caja([a[0], 0, a[1]], [b[0], 0.008, b[1]], { sin: ['-b'] });
    for (let k = 0; k < n; k++) { const z = -H / 2 + m + ((k + 0.5) / n) * (H - 2 * m); o.quad([[-W / 2 + m, 0.007, z - 0.0045], [W / 2 - m, 0.007, z - 0.0045], [W / 2 - m, 0.001, z + 0.0045], [-W / 2 + m, 0.001, z + 0.0045]], [0, 0.83, 0.55], [[0, 0], [1, 0], [1, 1], [0, 1]]); }
    o.con('liso', '#3a3a3a', 0.9); o.quad([[-W / 2 + m, 0.0006, -H / 2 + m], [W / 2 - m, 0.0006, -H / 2 + m], [W / 2 - m, 0.0006, H / 2 - m], [-W / 2 + m, 0.0006, H / 2 - m]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  },
  enchufe(o) {
    const s = 0.041; o.con('liso', '#f4f4f2', 0.35); o.redonda([-s, 0, -s], [s, 0.009, s], 0.004, { seg: 2 });
    o.con('liso', '#dcdcda', 0.4); o.local([0, 0.0092, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0], () => { o.torno([0, 0, 0], [[0.0205, 0.0004], [0.0195, 0], [0.019, -0.004], [0, -0.004]], 24); });
    o.con('liso', '#1b1b1c', 0.5); for (const k of [-0.0095, 0.0095]) o.cilindro([k, 0.005, 0], [k, 0.0056, 0], 0.0026, 0.0026, 10);
  },
  interruptor(o) { const s = 0.041; o.con('liso', '#f4f4f2', 0.35); o.redonda([-s, 0, -s], [s, 0.009, s], 0.004, { seg: 2 }); o.redonda([-0.028, 0.008, -0.028], [0.028, 0.0125, 0.028], 0.002, { seg: 1 }); },
  videoportero(o) {
    o.con('liso', '#f4f4f2', 0.3); o.redonda([-0.09, 0, -0.08], [0.09, 0.022, 0.08], 0.008, { seg: 3 });
    o.con(...NEGRO); o.redonda([-0.045, 0.022, -0.035], [0.08, 0.0235, 0.055], 0.001, { seg: 1, paso: 9 });
    o.con('liso', '#c8c8c6', 0.4); for (let k = 0; k < 3; k++) o.cilindro([-0.02 + k * 0.035, 0.022, -0.057], [-0.02 + k * 0.035, 0.0235, -0.057], 0.009, 0.009, 16);
    for (let k = 0; k < 5; k++) o.caja([-0.078, 0.022, -0.02 + k * 0.012], [-0.056, 0.0224, -0.017 + k * 0.012]);
  },
};

export function ponerEquipamiento(o, piso) {
  const H0 = piso.datos.alturas.libre.valor;
  for (const q of piso.datos.equipamiento) {
    const f = TIPOS[q.tipo]; if (!f) { console.warn('Equipamiento sin dibujo: ' + q.tipo); continue; }
    const c = q.caja, cx = (c[0] + c[2]) / 2, cy = (c[1] + c[3]) / 2, terr = piso.datos.espacios.find((e) => e.exterior && ['murete', 'losa', 'barandilla'].includes(q.tipo));
    const espacio = terr?.id ?? piso.espacioEn(cx, cy)?.id ?? 'fuera';
    o.en({ id: q.id, espacio: espacio === 'armario' ? 'principal' : espacio, capa: 'fijo' });
    const col = piso.datos.acabados[q.acabado]?.color ?? '#ffffff', H = q.z[1] - q.z[0];
    const enEjes = ['frente', 'platoDucha', 'murete', 'losa', 'barandilla'].includes(q.tipo);
    if (enEjes) f(o, q, { col, piso, H });
    else o.objeto(c, q.frente ?? 'norte', q.z[0], (W, D) => f(o, q, { col, piso, W, D, H }));
    // tapa de lo que llega al techo: solo se ve al quitar los techos
    const alto = q.tipo === 'armarioEmpotrado' ? piso.techoEn(cx, cy) : q.z[1], techo = piso.techoEn(cx, cy);
    if (techo && techo < H0 && alto > techo - 0.01) { o.en({ capa: 'corte' }).con('liso', q.tipo === 'armarioEmpotrado' ? '#d5d2cb' : col, 0.8, 0, 0.6); o.quad([[c[0], c[1], alto], [c[2], c[1], alto], [c[2], c[3], alto], [c[0], c[3], alto]], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]); }
  }
}
export function ponerInstalaciones(o, piso) {
  for (const p of piso.datos.instalaciones) {
    const f = PUNTOS[p.tipo]; if (!f) { console.warn('Instalación sin dibujo: ' + p.tipo); continue; }
    if (p.mira === 'abajo') { o.en({ id: p.id, espacio: p.espacio, capa: 'techo' }); o.local([p.x, p.y, p.z], [1, 0, 0], [0, 1, 0], [0, 0, -1], () => f(o, p)); continue; }
    const d = direccion(p.mira), detras = [p.x - d[0] * 0.02, p.y - d[1] * 0.02];
    const enMuro = piso.solidos.some((s) => detras[0] > s.caja[0] && detras[0] < s.caja[2] && detras[1] > s.caja[1] && detras[1] < s.caja[3] && p.z > s.z[0] && p.z < s.z[1]);
    o.en({ id: p.id, espacio: p.espacio, capa: enMuro ? 'fijo' : 'techo' });
    o.local([p.x, p.y, p.z], d[0] ? [0, 1, 0] : [1, 0, 0], [d[0], d[1], 0], [0, 0, 1], () => f(o, p));
  }
}
