// Lo fijo: cocina, baños, armario empotrado, cuadros, terraza, y los puntos de luz, enchufes y rejillas.
import { anillo, direccion, SOMBRA } from '../obra.js';
import { junta } from './huecos.js';

const INOX = ['liso', '#b4b6b6', 0.34, 1], CROMO = ['liso', '#d4d6d8', 0.12, 1], ALU = ['liso', '#b6b8b9', 0.45, 0.55]; // aluminio satinado: ni espejo ni negro donde refleja poco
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

/** Zócalo de aluminio de los muebles que no llegan al suelo. */
const zocalo = (o, q, W, D) => { o.con(...ALU); o.caja([0, 0, -q.z[0]], [W, D - 0.05, 0], { sin: ['-b', '-c', '+c'] }); };
/** Anillo plano entre dos contornos; sin el segundo, se cierra en el centro. */
function cara(o, fuera, dentro) {
  const n = fuera.length, m = fuera.reduce((s, v) => [s[0] + v[0] / n, s[1] + v[1] / n, v[2]], [0, 0, 0]);
  return o.rejilla(n, 1, (i, j) => (j ? (dentro ? dentro[i % n] : m) : fuera[i % n]), { cierraU: true, normal: () => [0, 0, 1], uv: () => [0, 0] });
}

/** Sombra de contacto alrededor de una placa pegada a la pared (medio ancho a, medio alto c), algo caída porque la luz viene de arriba. */
function sombra(o, a, c, m = 0.014) {
  const A = a + m, C = c + m, u = SOMBRA / 2, v = 0.0005; o.con('sombra', '#0c0c0e', 1);
  // cuatro franjas y el centro, para que el degradado mida lo mismo en todos los lados
  const X = [-A, -a, a, A], Z = [-C, -c, c, C], U = [0, 0.5 - u, 0.5 + u, 1];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== 1 || j !== 1) o.quad([[X[i], v, Z[j] - 0.003], [X[i + 1], v, Z[j] - 0.003], [X[i + 1], v, Z[j + 1] - 0.003], [X[i], v, Z[j + 1] - 0.003]], [0, 1, 0], [[U[i], U[j]], [U[i + 1], U[j]], [U[i + 1], U[j + 1]], [U[i], U[j + 1]]]);
}
/** Placa de mecanismo con el canto marcado. */
function mecanismo(o) { const s = 0.041; sombra(o, s, s); o.con('liso', '#b4b4b1', 0.5); o.redonda([-s, 0, -s], [s, 0.005, s], 0.004, { seg: 2 }); o.con('liso', '#f4f4f2', 0.35); o.redonda([0.0012 - s, 0.002, 0.0012 - s], [s - 0.0012, 0.009, s - 0.0012], 0.004, { seg: 2 }); }

const TIPOS = {
  muebleBajo(o, q, { col, W, D, H }) { // una sola línea de tirador de aluminio, corrida a media altura
    const linea = q.reparto === 'una puerta' ? 0 : 0.03, zl = H / 2 - linea / 2, arriba = q.reparto === 'tres cajones' ? 2 : 1;
    o.con('liso', col, 0.62); o.caja([0, 0, 0], [W, D - (linea ? 0.04 : 0.0205), H], { sin: ['-b', '+c'] });
    zocalo(o, q, W, D);
    o.con('liso', col, 0.62); if (!linea) { frente(o, 0, W, D - 0.019, D, 0, H); return; }
    frente(o, 0, W, D - 0.019, D, 0, zl);
    const h = (H - zl - linea) / arriba; for (let k = 0; k < arriba; k++) frente(o, 0, W, D - 0.019, D, zl + linea + k * h, zl + linea + (k + 1) * h);
    o.con(...ALU); o.caja([0, D - 0.022, zl - 0.003], [W, D - 0.012, zl + linea + 0.003], { sin: ['-b', '-a', '+a'] }); o.caja([0, D - 0.019, zl + J], [W, D - 0.001, zl + 0.005], { sin: ['-b', '-a', '+a'] });
  },
  muebleAlto(o, q, { col, W, D, H }) {
    o.con('liso', col, 0.62); o.caja([0, 0, 0.004], [W, D - 0.0195, H], { sin: ['-b', '-c', '+c'] });
    o.con('liso', '#eeeeec', 0.5); o.caja([0, 0, 0.0015], [W, D - 0.0195, 0.004], { sin: ['-b', '+c'] }); // por debajo son blancos
    if (q.reparto === 'microondas') { // mirando al sur, la derecha es la a pequeña
      const h = 0.39;
      o.con('liso', '#141517', 0.35); frente(o, 0, W, D - 0.02, D, 0, h);
      o.con(...NEGRO); o.redonda([0.13, D, 0.03], [W - 0.03, D + 0.004, h - 0.03], 0.002, { seg: 1, paso: 9 });
      o.con('liso', '#1d1f22', 0.2); o.redonda([0.03, D, 0.03], [0.12, D + 0.004, h - 0.03], 0.002, { seg: 1, paso: 9 });
      o.con(...ALU); o.cilindro([0.075, D + 0.004, 0.12], [0.075, D + 0.018, 0.12], 0.02, 0.019, 24);
      o.con('liso', '#6fc3d6', 0.4, 0, 0.5); o.caja([0.05, D + 0.004, 0.29], [0.1, D + 0.0046, 0.31]);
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
    o.caja([0, D - 0.0205, 0], [W, D - 0.0195, 0.1], { sin: ['-b', '-c'] }); // zócalo
  },
  huecoAparato(o, q, { W, D, H }) {
    o.con('liso', '#eeeeec', 0.5);
    o.caja([0, 0.02, 0], [0.004, D - 0.03, H], { sin: ['-a', '-c', '+c'] }); o.caja([W - 0.004, 0.02, 0], [W, D - 0.03, H], { sin: ['+a', '-c', '+c'] });
    o.con('liso', '#f1f0ec', 0.9); o.caja([0.004, 0, 0], [W - 0.004, 0.02, H], { sin: ['-a', '+a', '-b', '-c', '+c'] });
    // toma de agua y desagüe a la vista
    o.con('liso', '#e8e8e6', 0.4); o.redonda([W * 0.62, 0.02, 0.38], [W * 0.62 + 0.08, 0.03, 0.46], 0.004);
    o.con(...CROMO); o.cilindro([W * 0.3, 0.02, 0.42], [W * 0.3, 0.06, 0.42], 0.012, 0.012, 12); o.cilindro([W * 0.3, 0.05, 0.42], [W * 0.3, 0.05, 0.46], 0.016, 0.016, 10);
  },
  horno(o, q, { W, D, H, piso }) { // panel de acero con dos mandos y puerta de cristal hasta el zócalo
    const z1 = H - 0.003, zp = z1 - 0.115;
    o.con('liso', piso.datos.acabados.antracita.color, 0.62); o.caja([0, 0, 0], [W, D - 0.02, H], { sin: ['-b', '+c'] }); zocalo(o, q, W, D);
    o.con(...INOX); frente(o, 0.002, W - 0.002, D - 0.02, D, zp, z1, 0.002);
    o.con(...NEGRO); frente(o, 0.002, W - 0.002, D - 0.02, D + 0.004, 0, zp, 0.002);
    o.con('liso', '#050506', 0.15); o.redonda([0.09, D + 0.004, 0.13], [W - 0.09, D + 0.0046, zp - 0.12], 0.0003, { seg: 1, paso: 9 });
    o.con(...INOX); const zt = zp - 0.05;
    o.cilindro([0.05, D + 0.045, zt], [W - 0.05, D + 0.045, zt], 0.0085, 0.0085, 14);
    for (const a of [0.085, W - 0.085]) o.cilindro([a, D, zt], [a, D + 0.045, zt], 0.007, 0.007, 10);
    for (const a of [0.13, W - 0.13]) o.cilindro([a, D, zp + 0.057], [a, D + 0.022, zp + 0.057], 0.021, 0.019, 24);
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
  frente(o, q, { col, piso }) { // la cara, y aparte los cantos vistos: algo más oscuros y con una sombra fina en la pared
    const [x0, y0, x1, y1] = q.caja, k = x1 - x0 < y1 - y0 ? 0 : 1, [g, l] = k ? ['b', 'a'] : ['a', 'b'], mas = piso.espacioEn((x0 + x1) / 2 + (k ? 0 : 0.05), (y0 + y1) / 2 + (k ? 0.05 : 0)) !== null, da = mas ? '+' : '-';
    const lados = ['-a', '+a', '-b', '+b', '-c', '+c'], p0 = [x0, y0, q.z[0]], p1 = [x1, y1, q.z[1]];
    o.con('liso', col, 0.28); o.caja(p0, p1, { sin: lados.filter((c) => c !== da + g) });
    o.con('liso', '#c9c6c0', 0.5); o.caja(p0, p1, { sin: [da + g, (mas ? '-' : '+') + g, '-c'] });
    const s = mas ? 1 : -1, w = [x0, y0, x1, y1][mas ? k : k + 2] + s * 0.0006, m = 0.016, a = 0.5 + SOMBRA / 2, n = k ? [0, s, 0] : [s, 0, 0], pt = (t, z) => (k ? [t, w, z] : [w, t, z]), [t0, t1] = l === 'a' ? [x0, x1] : [y0, y1];
    o.con('sombra', '#4a4a4c', 1); const [z0, z1] = q.z;
    o.quad([pt(t0, z1), pt(t1, z1), pt(t1, z1 + m), pt(t0, z1 + m)], n, [[0.5, a], [0.5, a], [0.5, 1], [0.5, 1]]);
    for (const [t, d] of [[t0, -1], [t1, 1]]) o.quad([pt(t, z0), pt(t + d * m, z0), pt(t + d * m, z1), pt(t, z1)], n, [[0.5, a], [0.5, 1], [0.5, 1], [0.5, a]]);
    return true;
  },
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
  grifo(o, q, { W }) { // monomando de caño recto y bajo
    const a = W / 2, b = 0.03, z = 0.115; o.con(...CROMO);
    o.torno([a, b, 0], [[0.026, 0], [0.026, 0.006], [0.022, 0.01], [0.022, 0.135], [0.02, 0.14], [0, 0.14]], 24);
    o.cilindro([a, b, z - 0.01], [a, b + 0.205, z + 0.012], 0.0125, 0.0115, 16); o.cilindro([a, b + 0.193, z + 0.012], [a, b + 0.193, z - 0.014], 0.0105, 0.0105, 14);
    o.cilindro([a, b, 0.141], [a, b, 0.158], 0.02, 0.019, 20); o.redonda([a - 0.008, b - 0.01, 0.158], [a + 0.008, b + 0.095, 0.166], 0.0035);
  },
  armarioEmpotrado(o, q, { col, W, D, H }) {
    const w = W / q.hojas, b = D - 0.002; o.con('liso', col, 0.42);
    for (let i = 0; i < q.hojas; i++) o.caja([i * w, D - 0.022, 0.012], [(i + 1) * w, b, H], { sin: ['-a', '+a', '-b', '+c'] });
    for (let i = 0; i <= q.hojas; i++) junta(o, [i * w, b, 0.012], [i * w, b, H], [0, 1, 0]);
    junta(o, [0, b, H], [W, b, H], [0, 1, 0]);
    o.con('liso', '#c4c6c6', 0.25, 1);
    for (let i = 0; i < q.hojas; i++) { const a = i % 2 ? i * w + 0.04 : (i + 1) * w - 0.04; o.local([a, D - 0.002, 1.02], [1, 0, 0], [0, 0, 1], [0, 1, 0], () => o.torno([0, 0, 0], [[0.005, 0], [0.005, 0.012], [0.0125, 0.016], [0.0125, 0.024], [0.01, 0.027], [0, 0.027]], 18)); }
  },
  lavabo(o, q, { W, D, H }) {
    const zT = H - 0.02, oscuro = q.acabado === 'antracita', tono = oscuro ? '#18191b' : '#f6f6f5', brillo = oscuro ? 0.5 : 0.1;
    o.con('liso', tono, brillo); o.caja([0.002, 0, 0], [W - 0.002, D - 0.022, zT], { sin: ['-b', '+c'] });
    const h = zT / q.cajones;
    for (let k = 0; k < q.cajones; k++) { o.con('liso', tono, brillo); frente(o, 0.002, W - 0.002, D - 0.021, D - 0.002, k * h, (k + 1) * h - 0.014, 0.002); o.con('liso', oscuro ? '#0c0c0d' : '#8d8e8f', 0.5); o.caja([0.004, D - 0.03, (k + 1) * h - 0.016], [W - 0.004, D - 0.0215, (k + 1) * h], { sin: ['-b'] }); }
    if (!oscuro) { o.con(...ALU); for (const a of [0.05, W - 0.05]) for (const b of [0.06, D - 0.07]) o.cilindro([a, b, -q.z[0]], [a, b, 0], 0.014, 0.016, 14); } // patas
    // encimera cerámica fina de una pieza, con el seno metido en el mueble
    o.con(...LOZA); const m = 0.035, tr = 0.11, z = H, s = [m, tr, W - m, D - m];
    plancha(o, [0.003, 0.003, W - 0.003, D - 0.003], s, z, 0.045); o.anillos([contorno(0.004, W - 0.004, 0.004, D - 0.004, zT, 0.004), contorno(0, W, 0, D, zT + 0.002, 0.004), contorno(0, W, 0, D, z - 0.005, 0.004), contorno(0.0006, W - 0.0006, 0.0006, D - 0.0006, z - 0.002, 0.004), contorno(0.003, W - 0.003, 0.003, D - 0.003, z, 0.003)], { tapas: [false, false] });
    cuenco(o, s[0], s[2], s[1], s[3], z, 0.095, 0.045);
    o.con(...CROMO); o.torno([W / 2, (tr + D - m) / 2, z - 0.0955], [[0, 0.003], [0.02, 0.002], [0.023, 0]], 20);
    // grifo monomando
    const a = W / 2, b = 0.055; o.torno([a, b, z], [[0.024, 0], [0.022, 0.006], [0.02, 0.09], [0.021, 0.115], [0, 0.12]], 22);
    o.redonda([a - 0.013, b, z + 0.062], [a + 0.013, b + 0.125, z + 0.082], 0.006); o.redonda([a - 0.009, b - 0.012, z + 0.121], [a + 0.009, b + 0.08, z + 0.13], 0.004);
  },
  espejo(o, q, { W, D, H }) { // esquinas redondeadas y, si lleva luz, una banda metida 2 cm hacia dentro
    const R = 0.05, n = 8, borde = (m, z) => contorno(m, W - m, m, H - m, z, R - m * 0.6, n);
    o.local([0, 0, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0], () => {
      o.con('liso', '#c9cbcc', 0.4, 1); o.anillos([borde(0.012, 0), borde(0.012, D - 0.006), borde(0, D - 0.005), borde(0, D - 0.001)], { tapas: [false, false] });
      o.con('espejo', '#ffffff', 0.02, 1); cara(o, borde(0, D - 0.001));
      if (q.luz) { o.con('liso', '#fffdf8', 0.5, 0, 5); cara(o, borde(0.02, D + 0.0003), borde(0.036, D + 0.0003)); }
    });
  },
  inodoro(o, q, { W, D, H }) {
    const c = W / 2, n = 32; o.con(...LOZA);
    const seccion = (z, b0, b1, w, e = 2.6) => anillo(c, (b0 + b1) / 2, z, w / 2, (b1 - b0) / 2, n, e);
    o.anillos([seccion(0, 0.02, D * 0.8, W * 0.62, 4), seccion(0.03, 0.02, D * 0.8, W * 0.62, 4), seccion(0.2, 0.02, D * 0.84, W * 0.68, 4), seccion(0.32, 0.02, D * 0.96, W * 0.92, 4.6), seccion(0.385, 0.02, D * 0.99, W * 0.98, 5), seccion(0.395, 0.025, D * 0.985, W * 0.96, 5)]);
    // asiento y tapa bajada: casi rectangulares, con las esquinas redondeadas
    const t = 0.168, losa = (z, m) => contorno(m, W - m, t + m, D - m, z, 0.075 - m * 0.5, 7); o.con('liso', '#f5f5f3', 0.18);
    o.anillos([losa(0.397, 0.004), losa(0.402, 0), losa(0.412, 0), losa(0.415, 0.003)]);
    o.anillos([losa(0.418, 0.003), losa(0.424, 0), losa(0.436, 0), losa(0.442, 0.005), losa(0.4445, 0.025)]);
    o.con(...LOZA); o.redonda([0.005, 0, 0.36], [W - 0.005, 0.165, H - 0.035], 0.02, { paso: 0.12 }); o.redonda([0, 0, H - 0.036], [W, 0.17, H - 0.006], 0.01);
    o.con(...CROMO); o.torno([c, 0.085, H - 0.007], [[0.024, 0], [0.024, 0.005], [0.021, 0.007], [0, 0.007]], 24);
  },
  platoDucha(o, q) { // en ejes del piso
    const [x0, y0, x1, y1] = q.caja, z = q.z[1], b = 0.012;
    o.con('liso', '#f0f0ee', 0.35); o.redonda([x0, y0, 0], [x1, y1, z], 0.006, { paso: 0.2, seg: 2, exacta: true, forma: (p) => { const d = Math.min(p[0] - x0, x1 - p[0], p[1] - y0, y1 - p[1]); return p[2] > z - 1e-4 && d > 0.02 ? [p[0], p[1], z - b] : p; } });
    if (!q.desague) return true;
    const [cx, cy] = q.desague, s = 0.07, r = s - 0.003; // placa cuadrada de acero, con una ranura oscura alrededor
    o.con('liso', '#3f4243', 0.6); o.caja([cx - s, cy - s, z - b], [cx + s, cy + s, z - b + 0.0006], { sin: ['-c'] });
    o.con('liso', '#b7babb', 0.4, 0.35); o.redonda([cx - r, cy - r, z - b], [cx + r, cy + r, z - b + 0.004], 0.0015, { seg: 1, paso: 0.05 });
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
  aplique(o, p) { // disco plano pegado a la pared, con la cara hacia la estancia
    const r = p.ancho / 2; o.local([0, 0, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0], () => {
      o.con('liso', '#e4e4e2', 0.5); o.torno([0, 0, 0], [[r * 0.93, 0], [r * 0.93, 0.008]], 40);
      o.con('liso', '#f7f7f5', 0.35); o.torno([0, 0, 0], [[r * 0.93, 0.008], [r - 0.002, 0.009], [r, 0.012], [r, 0.03], [r - 0.003, 0.034], [r - 0.01, 0.036], [r * 0.5, 0.0372], [0, 0.0375]], 40);
    });
  },
  plafon(o, p) { const r = p.ancho / 2; o.con('liso', '#f3f3f1', 0.5); o.torno([0, 0, 0], [[r * 0.94, 0], [r, 0.006], [r, 0.03], [r * 0.95, 0.036]], 40); o.con('liso', '#fff8ec', 0.5, 0, 4); o.torno([0, 0, 0], [[r * 0.95, 0.036], [r * 0.7, 0.044], [0, 0.046]], 40); },
  foco(o, p) { const r = p.ancho / 2; o.con('liso', '#f4f4f2', 0.4); o.torno([0, 0, 0], [[r, 0], [r, 0.003], [r * 0.72, 0.005], [r * 0.66, 0.001]], 32); o.con('liso', '#fff6e6', 0.5, 0, 9); o.torno([0, 0, 0], [[r * 0.66, 0.001], [0, 0.001]], 32); },
  rejilla(o, p) {
    const W = p.ancho, H = p.alto, m = 0.012, n = Math.round((H - 2 * m) / 0.0125), cara = (b, v) => o.quad([[-W / 2 + m, b, -H / 2 + m], [W / 2 - m, b, -H / 2 + m], [W / 2 - m, b, H / 2 - m], [-W / 2 + m, b, H / 2 - m]], [0, 1, 0], [[0, 0], [1, 0], [1, v], [0, v]]);
    o.con('liso', '#f3f3f1', 0.45);
    for (const [a, b] of [[[-W / 2, -H / 2], [W / 2, -H / 2 + m]], [[-W / 2, H / 2 - m], [W / 2, H / 2]], [[-W / 2, -H / 2 + m], [-W / 2 + m, H / 2 - m]], [[W / 2 - m, -H / 2 + m], [W / 2, H / 2 - m]]]) o.caja([a[0], 0, a[1]], [b[0], 0.008, b[1]], { sin: ['-b'] });
    cara(0.005, 1); o.con('lamas', '#77797b', 0.9); cara(0.0056, n); // lamas casi cerradas: dibujadas con mipmaps, que de lejos no hacen aguas
  },
  enchufe(o) {
    mecanismo(o); o.con('liso', '#c4c4c1', 0.4); o.local([0, 0.0092, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0], () => { o.torno([0, 0, 0], [[0.0208, 0], [0.0205, 0.0005], [0, 0.0005]], 24); });
    o.con('liso', '#1b1b1c', 0.5); for (const k of [-0.0095, 0.0095]) o.cilindro([k, 0.009, 0], [k, 0.0102, 0], 0.0028, 0.0028, 10);
  },
  interruptor(o) { mecanismo(o); o.con('liso', '#a9a9a6', 0.6); o.redonda([-0.0292, 0.008, -0.0292], [0.0292, 0.0095, 0.0292], 0.001, { seg: 1 }); o.con('liso', '#f4f4f2', 0.35); o.redonda([-0.028, 0.008, -0.028], [0.028, 0.0125, 0.028], 0.002, { seg: 1 }); },
  videoportero(o) {
    sombra(o, 0.09, 0.08);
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
