// Muebles sueltos. Cada uno se dibuja dentro de su caja: a = ancho, b = de la trasera al frente, c = alto.
import { ruido, azar, anillo } from '../obra.js';

const ROBLE = ['madera', '#ffffff', 0.55], NEGRO = ['liso', '#1d1d1e', 0.5];
const LINO = '#d9d0c1', LINO2 = '#c8bba7', BLANCO = '#eeebe4', BEIGE = '#c9b496', GRIS = '#a9a69f', SALVIA = '#98a08c', TEJA = '#b98a6d';

const pata = (o, a, b, z0, z1, r0, r1, da = 0, db = 0) => o.cilindro([a + da, b + db, z0], [a, b, z1], r0, r1, 12);

/** Cojín: dos caras abombadas con las esquinas en punta y arrugas suaves. */
function cojin(o, w, h, g, semilla, n = 14) {
  if (!o.detalle) n = 6;
  for (const s of [-1, 1]) o.rejilla(n, n, (i, j) => {
    const u = (i / n) * 2 - 1, v = (j / n) * 2 - 1, k = Math.max(0, (1 - u ** 4) * (1 - v ** 4)) ** 0.55;
    const e = 1 - 0.07 * (1 - Math.abs(v) ** 3) * Math.abs(u) ** 3, f = 1 - 0.07 * (1 - Math.abs(u) ** 3) * Math.abs(v) ** 3;
    return [(u * e * w) / 2, s * (g / 2) * k * (1 + 0.1 * ruido(u * 2.3 + 5, v * 2.3, semilla + s)), (v * f * h) / 2];
  }, { uv: (i, j) => [(i / n) * w, (j / n) * h], fuera: [0, s, 0] });
}
const almohada = (o, a, b, z, w, h, g, tumba, sem, giro = 0) => o.local([a, b, z], [Math.cos(giro), Math.sin(giro), 0], [-Math.sin(giro), Math.cos(giro), 0], [0, 0, 1], () => o.inclinado([0, 0, 0], tumba, () => cojin(o, w, h, g, sem)));

function libros(o, a, b, z, sem, n = 3) {
  const r = azar(sem), cs = ['#e4ddd0', '#7f8b86', '#c39d7c', '#4b5055', '#d8cdb9'];
  for (let k = 0; k < n; k++) {
    const g = 0.018 + r() * 0.014, w = 0.23 - k * 0.022, d = 0.17 - k * 0.012;
    o.girado([a, b, z], (r() - 0.5) * 0.35, () => {
      o.con('liso', cs[(sem + k) % 5], 0.7); o.caja([-w / 2, -d / 2, 0], [w / 2, d / 2, 0.002]); o.caja([-w / 2, -d / 2, g - 0.002], [w / 2, d / 2, g]); o.caja([-w / 2, -d / 2, 0.002], [-w / 2 + 0.003, d / 2, g - 0.002]);
      o.con('liso', '#efeae0', 0.9); o.caja([-w / 2 + 0.003, -d / 2 + 0.004, 0.002], [w / 2 - 0.004, d / 2 - 0.004, g - 0.002], { sin: ['-c', '+c'] });
    });
    z += g;
  }
  return z;
}
function jarron(o, a, b, z, e = 1, hex = '#d9d2c5', ramas = 0, sem = 1) {
  o.con('liso', hex, 0.75);
  o.torno([a, b, z], [[0, 0], [0.04, 0], [0.062, 0.02], [0.078, 0.065], [0.074, 0.11], [0.05, 0.15], [0.028, 0.175], [0.026, 0.2], [0.032, 0.212], [0.026, 0.211], [0.02, 0.195], [0.02, 0.16]].map(([r, h]) => [r * e, h * e]), 28);
  const r = azar(sem + 3);
  for (let k = 0; k < ramas; k++) { // ramas secas finas
    const t = r() * 6.28, s = 0.06 + r() * 0.12, h = 0.28 + r() * 0.2, z0 = z + 0.17 * e, pt = (q) => [a + Math.cos(t) * s * q * q, b + Math.sin(t) * s * q * q, z0 + h * q];
    o.con('liso', '#8c7355', 0.9); o.tubo([pt(0), pt(0.35), pt(0.7), pt(1)], 0.0016, 5);
    o.con('liso', '#cbb48f', 0.95);
    for (let i = 0; i < 11; i++) { const q = 0.5 + i * 0.05, c = pt(q), g = r() * 6.28; o.redonda([c[0] + Math.cos(g) * 0.009 - 0.005, c[1] + Math.sin(g) * 0.009 - 0.005, c[2] - 0.009], [c[0] + Math.cos(g) * 0.009 + 0.005, c[1] + Math.sin(g) * 0.009 + 0.005, c[2] + 0.009], 0.0049, { seg: 1, paso: 1 }); }
  }
}
function lampara(o, a, b, z) {
  o.con('liso', '#e8e2d6', 0.6); o.torno([a, b, z], [[0, 0], [0.05, 0], [0.066, 0.03], [0.07, 0.07], [0.055, 0.115], [0.022, 0.145], [0.01, 0.15], [0.01, 0.19]], 28);
  o.con('lino', '#f3ead9', 0.95);
  o.torno([a, b, z], [[0.105, 0.17], [0.085, 0.33]], 32); o.torno([a, b, z], [[0.083, 0.33], [0.103, 0.17]], 32, {});
  for (const [r, h] of [[0.105, 0.17], [0.085, 0.33]]) o.torno([a, b, z], [[r - 0.003, h - 0.002], [r + 0.0008, h - 0.002], [r + 0.0008, h + 0.003], [r - 0.003, h + 0.003]], 32);
}

const TIPOS = {
  sofa(o, W, D, H) {
    const z0 = 0.13, br = 0.17, asiento = 0.42;
    o.con(...ROBLE); for (const a of [0.09, W - 0.09]) for (const [b, s] of [[0.1, -1], [D - 0.1, 1]]) pata(o, a, b, 0, z0 + 0.01, 0.014, 0.024, (a < W / 2 ? -1 : 1) * 0.02, s * 0.02);
    o.con('lino', LINO, 0.95);
    o.redonda([0.02, 0.02, z0], [W - 0.02, D - 0.05, z0 + 0.13], 0.03);
    o.redonda([0.01, 0, z0 + 0.02], [W - 0.01, 0.2, H - 0.12], 0.06, { inflar: 0.006 }); // respaldo
    for (const a of [0, W - br]) o.redonda([a, 0.01, z0 + 0.01], [a + br, D - 0.03, 0.6], 0.055, { inflar: 0.008 });
    const n = Math.max(2, Math.round((W - 2 * br) / 0.95)), w = (W - 2 * br) / n;
    for (let k = 0; k < n; k++) {
      const a = br + k * w;
      o.redonda([a + 0.004, 0.18, z0 + 0.12], [a + w - 0.004, D, asiento + 0.02], 0.055, { inflar: 0.018, paso: 0.1, forma: (p) => [p[0], p[1], p[2] + 0.006 * ruido(p[0] * 7, p[1] * 7, 3)] });
      o.inclinado([a + 0.006, 0.2, asiento], 0.2, () => o.redonda([0, -0.01, 0], [w - 0.012, 0.17, 0.42], 0.065, { inflar: 0.028, paso: 0.09, forma: (p) => [p[0], p[1] + 0.008 * ruido(p[0] * 6, p[2] * 6, 9 + k), p[2] + 0.008 * ruido(p[0] * 5, 1, 4 + k)] }));
    }
    o.con('punto', SALVIA, 0.95); almohada(o, br + 0.24, 0.47, asiento + 0.235, 0.46, 0.46, 0.15, 0.33, 2, -0.12);
    o.con('lino', '#efe8db', 0.95); almohada(o, br + 0.5, 0.52, asiento + 0.21, 0.42, 0.4, 0.14, 0.42, 5, 0.16);
    o.con('lino', BEIGE, 0.95); almohada(o, W - br - 0.25, 0.47, asiento + 0.235, 0.46, 0.46, 0.15, 0.32, 8, 0.12);
  },
  alfombra(o, W, D) {
    const n = o.detalle ? [Math.round(W / 0.12), Math.round(D / 0.12)] : [1, 1];
    o.con('lana', '#ddd5c6', 0.98); o.redonda([0, 0, 0.0005], [W, D, 0.012], 0.005, { paso: Math.min(W / n[0], D / n[1]), seg: 1 });
  },
  mesaCentro(o, W, D, H) { // tablero ovalado y balda
    o.con(...ROBLE); const e = 3.2, n = 48, s = (z, k) => anillo(W / 2, D / 2, z, (W / 2) * k, (D / 2) * k, n, e);
    o.anillos([s(H - 0.03, 0.975), s(H - 0.012, 1), s(H - 0.004, 1), s(H, 0.99)]);
    o.anillos([s(0.13, 0.8), s(0.135, 0.81), s(0.145, 0.81), s(0.15, 0.8)]);
    for (const a of [0.17, W - 0.17]) for (const b of [0.12, D - 0.12]) pata(o, a, b, 0, H - 0.025, 0.013, 0.02, (a < W / 2 ? -1 : 1) * 0.05, (b < D / 2 ? -1 : 1) * 0.03);
    const z = libros(o, W * 0.32, D * 0.52, H, 4, 2); jarron(o, W * 0.66, D * 0.5, H, 0.62, '#e9e4da');
    o.con('liso', TEJA, 0.7); o.torno([W * 0.32, D * 0.52, z], [[0, 0], [0.03, 0], [0.045, 0.02], [0.05, 0.035], [0.047, 0.035], [0.04, 0.02], [0, 0.008]], 24);
  },
  muebleTv(o, W, D, H) {
    const z0 = 0.15; o.con(...ROBLE);
    for (const a of [0.12, W - 0.12]) for (const [b, s] of [[0.07, 0], [D - 0.07, 1]]) pata(o, a, b, 0, z0, 0.012, 0.02, (a < W / 2 ? -1 : 1) * 0.03, s * 0.02);
    const g = 0.02;
    o.redonda([0, 0, H - g], [W, D, H], 0.004, { seg: 2, paso: 0.4, veta: 'a' }); o.redonda([0, 0, z0], [W, D, z0 + g], 0.004, { seg: 2, paso: 0.4, veta: 'a' });
    for (const a of [0, W - g]) o.redonda([a, 0, z0 + g], [a + g, D, H - g], 0.003, { seg: 1, veta: 'c' });
    o.caja([g, 0.004, z0 + g], [W - g, 0.012, H - g], { sin: ['-b'], veta: 'a' });
    const h = W / 3; for (const a of [h, 2 * h]) o.caja([a - g / 2, 0.012, z0 + g], [a + g / 2, D - 0.022, H - g], { sin: ['-b', '-c', '+c'], veta: 'c' });
    for (const k of [0, 2]) { // puertas con ranuras
      const a0 = g + (k ? 2 * h - g / 2 : 0) + 0.002, a1 = k ? W - g - 0.002 : h - 0.002, z1 = H - g - 0.003, n = Math.round((a1 - a0) / 0.024);
      for (let i = 0; i < n; i++) o.redonda([a0 + ((a1 - a0) * i) / n + 0.0015, D - 0.024, z0 + g + 0.003], [a0 + ((a1 - a0) * (i + 1)) / n - 0.0015, D - 0.006, z1], 0.004, { seg: 1, paso: 0.4, veta: 'c' });
      o.con('liso', '#5b4a38', 0.9); o.caja([a0, D - 0.028, z0 + g], [a1, D - 0.024, z1], { sin: ['-b'] }); o.con(...ROBLE);
    }
    libros(o, W / 2 - 0.08, D * 0.5, z0 + g, 7, 3);
    // televisor
    const t = 1.12, th = 0.64, b = D * 0.38, z = H + 0.06; o.con('liso', '#0c0d0e', 0.35);
    o.redonda([W / 2 - t / 2, b - 0.018, z], [W / 2 + t / 2, b + 0.006, z + th], 0.004, { seg: 1, paso: 0.3 });
    o.con('liso', '#08090b', 0.07); o.caja([W / 2 - t / 2 + 0.006, b + 0.006, z + 0.012], [W / 2 + t / 2 - 0.006, b + 0.0075, z + th - 0.006], { sin: ['-b'] });
    o.con('liso', '#0c0d0e', 0.4); for (const s of [-1, 1]) { o.caja([W / 2 + s * 0.36 - 0.012, b - 0.012, H + 0.006], [W / 2 + s * 0.36 + 0.012, b - 0.002, z + 0.02]); o.redonda([W / 2 + s * 0.36 - 0.015, b - 0.1, H], [W / 2 + s * 0.36 + 0.015, b + 0.12, H + 0.008], 0.003, { seg: 1 }); }
    jarron(o, W - 0.17, D * 0.5, H, 1, '#cfc6b6', 7, 2);
  },
  planta(o, W, D, H, q) {
    const r = Math.min(W, D) / 2, h = 0.34, c = [W / 2, D / 2, 0];
    o.con('liso', '#efede8', 0.55); o.torno(c, [[0, 0.012], [r * 0.7, 0.012], [r * 0.74, 0], [r * 0.8, 0.02], [r * 0.99, h - 0.02], [r, h], [r * 0.93, h], [r * 0.9, h - 0.05]], 40);
    o.con('liso', '#4a3b2f', 1); o.torno(c, [[r * 0.91, h - 0.045], [r * 0.5, h - 0.036], [0, h - 0.03]], 20);
    const P = o.recursos.planta; if (!P) return;
    const k = (H - h + 0.04) / P.alto, t = (m) => ({ ...m, pos: m.pos.map((v, i) => v * (i % 3 === 2 ? k : k * 0.72)) });
    o.local([W / 2, D / 2, h - 0.04], [1, 0, 0], [0, 1, 0], [0, 0, 1], () => {
      o.con('tronco', '#ffffff', 0.9); o.malla(t(P.tronco)); o.con('hoja', '#ffffff', 0.55); o.malla(t(P.hojas));
    });
    o.piezas.at(-1).id = q.id;
  },
  mesaComedor(o, W, D, H) {
    o.con(...ROBLE); o.redonda([0, 0, H - 0.028], [W, D, H], 0.01, { paso: 0.16, seg: 2 });
    const m = 0.07; for (const a of [m, W - m]) for (const b of [m, D - m]) pata(o, a, b, 0, H - 0.026, 0.017, 0.028, (a < W / 2 ? -1 : 1) * 0.02, (b < D / 2 ? -1 : 1) * 0.02);
    o.caja([m, m - 0.01, H - 0.09], [W - m, m + 0.01, H - 0.028]); o.caja([m, D - m - 0.01, H - 0.09], [W - m, D - m + 0.01, H - 0.028]);
    o.caja([m - 0.01, m, H - 0.09], [m + 0.01, D - m, H - 0.028]); o.caja([W - m - 0.01, m, H - 0.09], [W - m + 0.01, D - m, H - 0.028]);
    o.con('liso', '#e3ddd1', 0.5); o.torno([W / 2, D / 2, H], [[0, 0.004], [0.05, 0], [0.06, 0.006], [0.12, 0.035], [0.15, 0.065], [0.146, 0.067], [0.11, 0.04], [0.05, 0.013], [0, 0.011]], 40);
    const r = azar(5); // fruta
    for (let k = 0; k < 5; k++) { const t = k * 1.3, s = k === 4 ? 0 : 0.055, R = 0.036 + r() * 0.004; o.con('liso', ['#b9b25a', '#c98f4a', '#a9ab58', '#c47f45', '#bdb560'][k], 0.5); o.torno([W / 2 + s * Math.cos(t), D / 2 + s * Math.sin(t), H + (k === 4 ? 0.075 : 0.02)], [[0, 0.004], [R * 0.6, 0.006], [R, R * 0.9], [R * 0.85, R * 1.5], [R * 0.4, R * 1.86], [0, R * 1.78]], 16); }
  },
  silla(o, W, D, H) { // asiento tapizado y respaldo curvo de roble
    const zs = 0.45; o.con(...ROBLE);
    for (const s of [-1, 1]) {
      const a = W / 2 + s * (W / 2 - 0.045);
      pata(o, a, D - 0.06, 0, zs - 0.02, 0.011, 0.017, s * 0.02, 0.025);
      o.tubo([[a + s * 0.018, 0.02, 0], [a, 0.075, zs - 0.03], [a, 0.06, zs + 0.12], [a - s * 0.004, 0.03, H - 0.05]], 0.0135, 10, { suave: 2 });
    }
    o.caja([0.05, 0.075, zs - 0.045], [W - 0.05, 0.093, zs - 0.012]); o.caja([0.05, D - 0.075, zs - 0.045], [W - 0.05, D - 0.057, zs - 0.012]);
    for (const a of [0.04, W - 0.056]) o.caja([a, 0.09, zs - 0.045], [a + 0.016, D - 0.075, zs - 0.012]);
    const n = 14, g = 0.016, z0 = H - 0.14, z1 = H; // respaldo
    const f = (i, t) => { const u = i / n; return [0.02 + u * (W - 0.04), 0.012 + 0.045 * (2 * u - 1) ** 2 + t, 0]; };
    const perfil = [[0, z0 + 0.012], [0.004, z0 + 0.002], [g - 0.004, z0 + 0.002], [g, z0 + 0.012], [g, z1 - 0.01], [g - 0.004, z1], [0.004, z1], [0, z1 - 0.01]];
    o.rejilla(n, perfil.length, (i, j) => { const [t, z] = perfil[j % perfil.length], p = f(i, t); return [p[0], p[1], z]; }, { uv: (i, j) => [j * 0.03, (i / n) * W], fuera: 'centro' });
    for (const i of [0, n]) { const p = o.pieza(), c = f(i, g / 2), k = i ? 1 : -1, m = o._v(p, [c[0], c[1], (z0 + z1) / 2], [k, 0, 0], 0, 0); perfil.forEach(([t, z]) => { const v = f(i, t); o._v(p, [v[0], v[1], z], [k, 0, 0], t, z); }); perfil.forEach((_, j) => p.idx.push(m, m + 1 + j, m + 1 + ((j + 1) % perfil.length))); }
    o.con('lino', LINO2, 0.95); o.redonda([0.015, 0.055, zs - 0.014], [W - 0.015, D - 0.01, zs + 0.025], 0.018, { inflar: 0.008, paso: 0.08 });
  },
  cama(o, W, D, H) { // cabecero en b = 0
    const hc = 0.09, ind = W < 1.1, zc = 0.3, zm = 0.52;
    o.con('lino', LINO2, 0.95); // cabecero tapizado en paños verticales
    const n = Math.round(W / 0.3); for (let k = 0; k < n; k++) o.redonda([(k / n) * W + 0.001, 0, 0.1], [((k + 1) / n) * W - 0.001, hc, H], 0.03, { inflar: 0.01, paso: 0.12 });
    o.redonda([0.015, hc - 0.01, 0.12], [W - 0.015, D - 0.01, zc], 0.025, { paso: 0.16 });
    o.con(...ROBLE); for (const a of [0.09, W - 0.09]) for (const b of [0.16, D - 0.12]) pata(o, a, b, 0, 0.125, 0.016, 0.023);
    o.con('punto', '#f1eee8', 0.95); o.redonda([0.02, hc, zc - 0.005], [W - 0.02, D - 0.015, zm], 0.055, { paso: 0.14 });
    // edredón: cae por los lados y por los pies
    const tela = (b0, b1, z, cae, g, sem, col, mat) => {
      const nu = o.detalle ? 46 : 14, nv = o.detalle ? Math.round((b1 - b0) / 0.045) : 8, ancho = W + 2 * g, r = 0.06;
      const L = ancho / 2 - r + (Math.PI / 2) * r + cae;
      const perf = (s) => { const q = Math.abs(s), e = Math.sign(s), h = ancho / 2 - r; if (q <= h) return [s, 0, 0]; const t = (q - h) / r; if (t < Math.PI / 2) return [e * (h + r * Math.sin(t)), -r * (1 - Math.cos(t)), t / (Math.PI / 2)]; return [e * (h + r), -r - (q - h - (Math.PI / 2) * r), 1]; };
      o.con(mat, col, 0.95);
      const f = (i, j) => {
        const s = ((i / nu) * 2 - 1) * L, v = j / nv, b = b0 + v * (b1 - b0), [a, dz, k] = perf(s);
        const zz = z + dz; const arr = 0.011 * ruido(s * 5, b * 4, sem) + 0.007 * ruido(s * 13, b * 9, sem + 1);
        const pl = k > 0.5 ? 0.012 * Math.sin(b * 17 + 3 * ruido(b * 3, 1, sem)) * Math.min(1, -dz * 5) : 0;
        const borde = Math.min(1, Math.min(j, nv - j) / 2, Math.min(i, nu - i) / 2);
        return [W / 2 + a + (k > 0.5 ? Math.sign(s) * (pl + arr) : 0), b + 0.012 * ruido(s * 4, sem, 2) * (j === 0 || j === nv ? 1 : 0), zz + (1 - k) * (arr + 0.014) * (0.35 + 0.65 * borde)];
      };
      o.rejilla(nu, nv, (i, j) => f(i, j), { uv: (i, j) => [((i / nu) * 2 - 1) * L, (j / nv) * (b1 - b0)], fuera: [0, 0, 1] });
    };
    const zt = zm + 0.012, bt = hc + (ind ? 0.5 : 0.56);
    tela(bt, D - 0.004, zt + 0.012, 0.2, -0.002, 11, BLANCO, 'lino');
    tela(bt - 0.13, bt + 0.13, zt + 0.032, 0.18, 0.004, 11, '#f4f1ea', 'lino'); // vuelta del embozo
    // caída en los pies
    { const nu = 30, nv = 7, z1 = zt + 0.024; o.con('lino', BLANCO, 0.95); o.rejilla(nu, nv, (i, j) => { const u = i / nu, v = j / nv; return [0.0 + u * W, D - 0.03 + 0.03 * Math.min(1, v * 3) + 0.006 * ruido(u * 9, v * 3, 4) * v, z1 - (v < 0.34 ? 0.02 * (v * 3) ** 2 : 0.02 + (v - 0.34) * 0.36)]; }, { uv: (i, j) => [(i / nu) * W, (j / nv) * 0.3], fuera: [0, 1, 0.3] }); }
    tela(D - 0.62, D - 0.16, zt + 0.04, 0.23, 0.008, 11, BEIGE, 'punto'); // manta: mismas arrugas que el edredón, para que no la atraviese
    // almohadas
    const pw = ind ? 0.66 : W > 1.45 ? 0.68 : 0.6, xs = ind ? [W / 2] : [W * 0.265, W * 0.735];
    xs.forEach((a, k) => { o.con('lino', '#f3f0ea', 0.95); almohada(o, a, hc + 0.13, zm + 0.2, pw, 0.42, 0.17, 0.5, 3 + k); o.con('lino', '#e7e0d3', 0.95); almohada(o, a + (k ? -0.02 : 0.02), hc + 0.27, zm + 0.185, pw * 0.94, 0.38, 0.16, 0.62, 13 + k); });
    o.con('punto', ind ? SALVIA : TEJA, 0.95); almohada(o, W / 2, hc + 0.42, zm + 0.155, 0.46, 0.29, 0.13, 0.62, 23);
  },
  mesilla(o, W, D, H) {
    const z0 = 0.16; o.con(...ROBLE); for (const a of [0.05, W - 0.05]) for (const b of [0.05, D - 0.05]) pata(o, a, b, 0, z0, 0.011, 0.018, (a < W / 2 ? -1 : 1) * 0.012, b < D / 2 ? 0 : 0.012);
    const g = 0.018; o.redonda([0, 0, H - g], [W, D, H], 0.005, { seg: 2, paso: 0.2, veta: 'a' }); o.redonda([0, 0, z0], [W, D, z0 + g], 0.005, { seg: 2, paso: 0.2, veta: 'a' });
    for (const a of [0, W - g]) o.caja([a, 0, z0 + g], [a + g, D - 0.004, H - g], { sin: ['-c', '+c'], veta: 'c' }); o.caja([g, 0, z0 + g], [W - g, 0.01, H - g], { sin: ['-b', '-a', '+a'] });
    o.redonda([g + 0.002, 0.05, H - g - 0.135], [W - g - 0.002, D - 0.003, H - g - 0.003], 0.003, { seg: 1, veta: 'a', paso: 0.2 });
    o.con('liso', '#8d7a5e', 0.35, 1); o.cilindro([W / 2, D - 0.003, H - g - 0.07], [W / 2, D + 0.0, H - g - 0.07], 0.012, 0.012, 16);
    lampara(o, W * 0.5, D * 0.42, H); libros(o, W * 0.5, D * 0.5, z0 + g, 9, 2);
  },
  armario(o, W, D, H) {
    const n = Math.round(W / 0.5), w = W / n; o.con('liso', '#ece9e3', 0.55); o.caja([0, 0, 0.06], [W, D - 0.022, H]);
    o.con('liso', '#d9d5cd', 0.7); o.caja([0.01, 0, 0], [W - 0.01, D - 0.05, 0.06], { sin: ['-c', '+c'] });
    o.con('liso', '#f0ede7', 0.5); for (let k = 0; k < n; k++) o.redonda([k * w + 0.0015, D - 0.021, 0.063], [(k + 1) * w - 0.0015, D - 0.012, H - 0.002], 0.002, { seg: 1, paso: 9 });
    o.con(...ROBLE); for (let k = 0; k < n; k++) { const a = k % 2 ? k * w + 0.035 : (k + 1) * w - 0.035; o.redonda([a - 0.007, D - 0.012, 0.98], [a + 0.007, D, 1.2], 0.005, { seg: 2, paso: 1 }); }
  },
  escritorio(o, W, D, H) {
    o.con(...ROBLE); o.redonda([0, 0, H - 0.024], [W, D, H], 0.007, { paso: 0.16, seg: 2 });
    for (const a of [0.06, W - 0.06]) for (const b of [0.06, D - 0.06]) pata(o, a, b, 0, H - 0.022, 0.014, 0.022, (a < W / 2 ? -1 : 1) * 0.015, (b < D / 2 ? -1 : 1) * 0.015);
    o.con('liso', '#f0ede7', 0.5); o.redonda([W - 0.5, 0.03, H - 0.12], [W - 0.1, D - 0.03, H - 0.0245], 0.004, { seg: 1, paso: 0.2 });
    libros(o, W - 0.2, D * 0.35, H, 3, 3);
    o.con('liso', '#c6c8ca', 0.4, 0.8); o.redonda([W / 2 - 0.19, D * 0.3, H], [W / 2 + 0.13, D * 0.3 + 0.22, H + 0.013], 0.005, { seg: 1, paso: 0.2 }); // portátil
    o.inclinado([W / 2 - 0.19, D * 0.3 + 0.004, H + 0.013], 0.28, () => { o.redonda([0, -0.005, 0], [0.32, 0, 0.21], 0.002, { seg: 1, paso: 0.2 }); o.con('liso', '#0a0b0d', 0.1); o.caja([0.006, 0, 0.008], [0.314, 0.0006, 0.204]); });
    o.con('liso', '#2b2c2e', 0.6); o.caja([W / 2 - 0.175, D * 0.3 + 0.03, H + 0.013], [W / 2 + 0.115, D * 0.3 + 0.125, H + 0.0136]);
    // flexo
    const a = 0.16, b = 0.12; o.con(...NEGRO); o.torno([a, b, H], [[0, 0.014], [0.07, 0.012], [0.075, 0.0]].reverse(), 28);
    o.tubo([[a, b, H + 0.01], [a, b, H + 0.24], [a + 0.05, b + 0.03, H + 0.36], [a + 0.15, b + 0.09, H + 0.37]], 0.006, 8, { suave: 2 });
    o.torno([a + 0.16, b + 0.095, H + 0.29], [[0.07, 0], [0.066, 0.02], [0.03, 0.07], [0.012, 0.085], [0, 0.085]], 28); o.con('liso', '#efe9dc', 0.8); o.torno([a + 0.16, b + 0.095, H + 0.291], [[0.028, 0.068], [0.064, 0.02], [0.068, 0]], 28);
  },
  mesaTerraza(o, W, D, H) {
    o.con('madera', '#b3a08a', 0.7); const n = 7; for (let k = 0; k < n; k++) o.redonda([0, (k / n) * D + 0.003, H - 0.02], [W, ((k + 1) / n) * D - 0.003, H], 0.004, { seg: 1, paso: 0.3 });
    for (const a of [0.06, W - 0.09]) o.caja([a, 0.02, H - 0.045], [a + 0.03, D - 0.02, H - 0.02]);
    for (const [a, s] of [[0.1, 1], [W - 0.1, 1]]) for (const k of [0, 1]) { const b0 = k ? 0.04 : D - 0.04, b1 = D - b0; o.tubo([[a + s * k * 0.026, b0, 0], [a + s * k * 0.026, b1, H - 0.045]], 0.013, 6); }
    for (const b of [0.05, D - 0.05]) o.caja([0.1, b - 0.008, 0.06], [W - 0.07, b + 0.008, 0.085]);
    jarron(o, W * 0.5, D * 0.5, H, 0.55, '#c9a98c');
  },
  sillaTerraza(o, W, D, H) {
    o.con('madera', '#b3a08a', 0.7); const zs = 0.44;
    for (const a of [0.03, W - 0.03]) { o.tubo([[a, D - 0.02, 0], [a, 0.03, H]], 0.0125, 6); const e = a < W / 2 ? 1 : -1; o.tubo([[a + e * 0.027, 0.02, 0], [a + e * 0.027, D - 0.03, zs]], 0.0125, 6); }
    const b0 = D - 0.02 + (0.05 - D) * (zs / H) + 0.02, n = 6; for (let k = 0; k < n; k++) { const b = b0 + ((D - b0) * k) / n; o.redonda([0.045, b + 0.003, zs - 0.006], [W - 0.045, b + (D - b0) / n - 0.003, zs + 0.01], 0.003, { seg: 1, paso: 0.3 }); }
    for (let k = 0; k < 3; k++) { const z = H - 0.045 - k * 0.075, b = D - 0.02 + (0.05 - D) * (z / H); o.inclinado([0, b + 0.012, z], 0.42, () => o.redonda([0.02, 0, -0.026], [W - 0.02, 0.012, 0.026], 0.004, { seg: 1, paso: 0.3 })); }
    for (const [b, z] of [[0.05, 0.05], [D - 0.06, 0.09]]) o.caja([0.04, b - 0.008, z], [W - 0.04, b + 0.008, z + 0.022]);
  },
};

Object.assign(TIPOS, {
  taburete(o, W, D, H) { // asiento de roble y cuatro patas negras finas con reposapiés
    const g = 0.03, c = [W / 2, D / 2], r = 0.055, ds = (z, k) => anillo(c[0], c[1], z, (W / 2 - 0.02) * k, (D / 2 - 0.02) * k, 32, 3.6);
    o.con(...ROBLE); o.anillos([ds(H - g, 0.93), ds(H - g * 0.55, 1), ds(H - 0.005, 0.995), ds(H, 0.965)], { tapas: [true, false] });
    const t = ds(H, 0.965), v = (i, j) => (j ? [...c, H] : t[i % 32]); o.rejilla(32, 1, v, { cierraU: true, normal: () => [0, 0, 1], uv: (i, j) => [v(i, j)[1], v(i, j)[0]] }); // la veta, de lado a lado
    const e = [[r, r], [W - r, r], [W - r, D - r], [r, D - r]], pie = ([a, b], z) => { const k = 1 - z / H; return [a + Math.sign(a - c[0]) * (r - 0.012) * k, b + Math.sign(b - c[1]) * (r - 0.012) * k, z]; };
    o.con(...NEGRO); for (const p of e) o.cilindro(pie(p, 0), pie(p, H - g + 0.002), 0.0085, 0.0085, 8);
    const zr = H * 0.32, q = e.map((p) => pie(p, zr)); q.forEach((p, i) => o.cilindro(p, q[(i + 1) % 4], 0.0065, 0.0065, 6, { tapas: false }));
    const s = e.map((p) => pie(p, H - g - 0.008)); s.forEach((p, i) => o.cilindro(p, s[(i + 1) % 4], 0.0065, 0.0065, 6, { tapas: false }));
  },
  mesaAlta(o, W, D, H) { // tablero de roble sobre bastidor negro; sin travesaños abajo, para que los taburetes entren
    const g = 0.03, p = 0.016, m = 0.05; o.con(...ROBLE); o.redonda([0, 0, H - g], [W, D, H], 0.006, { seg: 2, paso: 0.25 });
    o.con(...NEGRO); for (const a of [m, W - m]) for (const b of [m, D - m]) o.redonda([a - p, b - p, 0], [a + p, b + p, H - g], 0.003, { seg: 1, paso: 0.3, veta: 'c' });
    for (const b of [m, D - m]) o.caja([m + p, b - 0.01, H - g - 0.045], [W - m - p, b + 0.01, H - g], { sin: ['-a', '+a', '+c'] }); for (const a of [m, W - m]) o.caja([a - 0.01, m + p, H - g - 0.045], [a + 0.01, D - m - p, H - g], { sin: ['-b', '+b', '+c'] });
    o.con('liso', '#e3ddd1', 0.5); o.torno([W * 0.5, D * 0.5, H], [[0, 0.004], [0.05, 0], [0.06, 0.006], [0.12, 0.035], [0.15, 0.065], [0.146, 0.067], [0.11, 0.04], [0.05, 0.013], [0, 0.011]], 32);
  },
  comoda(o, W, D, H) { // cajones blanco roto, tapa y patas de roble, uñero corrido entre cajones
    const z0 = 0.13, g = 0.02, f = Math.max(2, Math.round((H - z0) / 0.22)), n = Math.max(1, Math.round(W / 0.75)), h = (H - g - z0) / f, w = W / n;
    o.con(...ROBLE); for (const a of [0.07, W - 0.07]) for (const b of [0.06, D - 0.07]) pata(o, a, b, 0, z0 + 0.005, 0.012, 0.019, (a < W / 2 ? -1 : 1) * 0.02, b < D / 2 ? 0 : 0.015);
    o.redonda([0, 0, H - g], [W, D, H], 0.005, { seg: 2, paso: 0.25, veta: 'a' });
    o.con('liso', '#ece9e3', 0.55); o.caja([0.002, 0, z0], [W - 0.002, D - 0.024, H - g], { sin: ['+c', '+b'] }); o.con('liso', '#8f8a81', 0.8); o.caja([0.003, D - 0.026, z0 + 0.002], [W - 0.003, D - 0.024, H - g], { sin: ['-a', '+a', '-b', '-c', '+c'] });
    o.con('liso', '#f0ede7', 0.5); for (let j = 0; j < f; j++) for (let i = 0; i < n; i++) o.redonda([i * w + 0.002, D - 0.023, z0 + j * h + 0.0015], [(i + 1) * w - 0.002, D - 0.004, z0 + (j + 1) * h - 0.016], 0.003, { seg: 1, paso: 0.3 });
    jarron(o, W * 0.2, D * 0.5, H, 0.85); libros(o, W * 0.72, D * 0.5, H, 2, 2);
  },
});

export function ponerMuebles(o, piso) {
  for (const q of piso.datos.muebles) {
    const f = TIPOS[q.tipo]; if (!f) { console.warn('Mueble sin dibujo: ' + q.tipo); continue; }
    o.en({ id: q.id, espacio: q.espacio, capa: 'mueble' });
    o.objeto(q.caja, q.frente, q.z[0], (W, D) => f(o, W, D, q.z[1] - q.z[0], q), q.giro ?? 0);
  }
}
