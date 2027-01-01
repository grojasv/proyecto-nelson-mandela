// Constructor de mallas: junta piezas sueltas (posición, normal, uv, color, brillo) sin saber nada del piso.
// Se trabaja en los ejes de los datos (x, y, z hacia arriba, metros). El cambio a Three.js, (x, z, y), se hace al fundir.
// Sirve igual en el navegador, en los tests y para hornear la luz: así la luz horneada siempre casa con la malla.

import { aPlano } from '../nucleo/piso.js';

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const color = (hex) => [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));

export const resta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const suma = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const largo = (a) => Math.hypot(a[0], a[1], a[2]);
export const unidad = (a) => { const l = largo(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Ruido suave y repetible, de −1 a 1. */
export function ruido(x, y, s = 0) {
  const h = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 982451653); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1; };
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
}
/** Azar repetible 0..1 */
export const azar = (semilla) => { let s = (semilla * 48271 + 11) % 2147483647; return () => (s = (s * 48271) % 2147483647) / 2147483647; };

const DIR = { norte: [0, -1], sur: [0, 1], este: [1, 0], oeste: [-1, 0] };
export const direccion = (k) => DIR[k];
/** Parte de la textura de sombra que tapa el objeto; el resto, hasta el borde, es el degradado. */
export const SOMBRA = 0.75;

export class Obra {
  /** detalle: 1 normal, 0 ligero (para exportar). */
  constructor({ detalle = 1, recursos = {} } = {}) {
    this.piezas = []; this.detalle = detalle; this.recursos = recursos;
    this.ctx = { id: '', espacio: '', capa: 'fijo' };
    this.ac = { mat: 'liso', col: [0.8, 0.8, 0.8], r: 0.6, m: 0, emite: 0 };
    this.T = null;
  }
  /** Cambia el contexto (id, espacio, capa) y abre pieza nueva. */
  en(ctx) { Object.assign(this.ctx, ctx); return this; }
  /** Acabado actual: material, color #rrggbb, rugosidad, metal, luz propia. */
  con(mat, hex = '#ffffff', r = 0.6, m = 0, emite = 0) { this.ac = { mat, col: color(hex), r, m, emite }; return this; }
  usar(a) { return this.con(a.mat ?? 'liso', a.hex, a.r, a.m ?? 0, a.emite ?? 0); }
  /** Ejes locales: origen y vectores de ancho (a), fondo (b) y alto (c). Se anidan. */
  local(o, a, b, c, fn) {
    const antes = this.T, base = antes ?? { o: [0, 0, 0], a: [1, 0, 0], b: [0, 1, 0], c: [0, 0, 1] };
    const v = (p) => [0, 1, 2].map((i) => base.a[i] * p[0] + base.b[i] * p[1] + base.c[i] * p[2]);
    this.T = { o: suma(base.o, v(o)), a: v(a), b: v(b), c: v(c) };
    try { fn(); } finally { this.T = antes; }
  }
  /** Dibuja en las coordenadas de los datos antes del giro, también para puntos de instalación. */
  enPlanta(obj, fn) {
    if (!obj.giro) return fn();
    const marco = obj.caja ? obj : { caja: [obj.x, obj.y, obj.x, obj.y], giro: obj.giro };
    this.girado([...aPlano(marco, [0, 0]), 0], obj.giro * Math.PI / 180, fn);
  }
  /** Ejes de un objeto apoyado en su caja: a = ancho, b = de la trasera al frente, c = alto. */
  objeto(caja, frente, z, fn, giro = 0) {
    if (giro) return this.enPlanta({ caja, giro }, () => this.objeto(caja, frente, z, fn));
    const [x0, y0, x1, y1] = caja, f = DIR[frente];
    const o = [f[0] < 0 ? x1 : x0, f[1] < 0 ? y1 : y0, z];
    const ancho = f[0] ? y1 - y0 : x1 - x0, fondo = f[0] ? x1 - x0 : y1 - y0;
    this.local(o, f[0] ? [0, 1, 0] : [1, 0, 0], [f[0], f[1], 0], [0, 0, 1], () => fn(ancho, fondo));
  }
  girado(o, angulo, fn) { const c = Math.cos(angulo), s = Math.sin(angulo); this.local(o, [c, s, 0], [-s, c, 0], [0, 0, 1], fn); }
  inclinado(o, angulo, fn) { const c = Math.cos(angulo), s = Math.sin(angulo); this.local(o, [1, 0, 0], [0, c, s], [0, -s, c], fn); }

  pieza() {
    const p = { ...this.ctx, ...this.ac, pos: [], nor: [], uv: [], idx: [], cartas: [] };
    this.piezas.push(p); return p;
  }
  _v(p, q, n, u, v) {
    const T = this.T;
    if (T) {
      p.pos.push(T.o[0] + T.a[0] * q[0] + T.b[0] * q[1] + T.c[0] * q[2], T.o[1] + T.a[1] * q[0] + T.b[1] * q[1] + T.c[1] * q[2], T.o[2] + T.a[2] * q[0] + T.b[2] * q[1] + T.c[2] * q[2]);
      p.nor.push(T.a[0] * n[0] + T.b[0] * n[1] + T.c[0] * n[2], T.a[1] * n[0] + T.b[1] * n[1] + T.c[1] * n[2], T.a[2] * n[0] + T.b[2] * n[1] + T.c[2] * n[2]);
    } else { p.pos.push(q[0], q[1], q[2]); p.nor.push(n[0], n[1], n[2]); }
    p.uv.push(u, v);
    return p.pos.length / 3 - 1;
  }

  /** Cuadrilátero plano (vértices en orden). uv en metros. Si es grande lleva su propia carta en el mapa de luz. */
  quad(q, n, uv, { dens = 1, p = this.pieza() } = {}) {
    const lu = largo(resta(q[1], q[0])), lv = largo(resta(q[3], q[0]));
    const i = q.map((v, k) => this._v(p, v, n, uv[k][0], uv[k][1]));
    p.idx.push(i[0], i[1], i[2], i[0], i[2], i[3]);
    if (Math.max(lu, lv) > 0.3 && lu > 0.004 && lv > 0.004 && !p.emite) p.cartas.push({ v: i[0], w: lu, h: lv, dens });
    return p;
  }
  /** Caja de caras planas. sin: caras que no se ven ('-a','+a','-b','+b','-c','+c'). veta: eje de la fibra. */
  caja(p0, p1, { sin = [], veta, dens = 1, uvDe } = {}) {
    const d = resta(p1, p0), p = this.pieza();
    if (d.some((v) => v <= 0)) { this.piezas.pop(); return null; }
    veta ??= d[0] >= d[1] && d[0] >= d[2] ? 'a' : d[1] >= d[2] ? 'b' : 'c';
    const g = 'abc'.indexOf(veta), des = uvDe ?? [p0[0] * 0.37 + this.piezas.length * 0.173, p0[1] * 0.71 + this.piezas.length * 0.291];
    for (let e = 0; e < 3; e++) for (const s of [0, 1]) {
      if (sin.includes((s ? '+' : '-') + 'abc'[e])) continue;
      const i = (e + 1) % 3, j = (e + 2) % 3, n = [0, 0, 0]; n[e] = s ? 1 : -1;
      const pt = (u, v) => { const r = [0, 0, 0]; r[e] = s ? p1[e] : p0[e]; r[i] = u ? p1[i] : p0[i]; r[j] = v ? p1[j] : p0[j]; return r; };
      const q = [pt(0, 0), pt(1, 0), pt(1, 1), pt(0, 1)];
      const [cu, cv] = g === i ? [j, i] : g === j ? [i, j] : [i, j];
      this.quad(q, n, q.map((r) => [r[cu] - p0[cu] + des[0], r[cv] - p0[cv] + des[1]]), { p, dens });
    }
    return p;
  }

  /** Malla sobre una rejilla de puntos f(i, j) con normales suaves. */
  rejilla(nu, nv, f, { uv, cierraU = false, normal, fuera } = {}) {
    const p = this.pieza(), P = [], fila = nu + 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(cierraU && i === nu ? 0 : i, j));
    const N = P.map(() => [0, 0, 0]), tri = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * fila + i, b = a + 1, c = a + fila + 1, d = a + fila;
      for (const t of [[a, b, c], [a, c, d]]) {
        const n = cruz(resta(P[t[1]], P[t[0]]), resta(P[t[2]], P[t[0]]));
        if (largo(n) < 1e-12) continue;
        tri.push(t); for (const k of t) N[k] = suma(N[k], n);
      }
    }
    if (cierraU) for (let j = 0; j <= nv; j++) { const a = j * fila, b = a + nu, s = suma(N[a], N[b]); N[a] = s; N[b] = s; }
    // polos: filas en las que todos los puntos coinciden
    for (const j of [0, nv]) {
      const a = j * fila; let junto = true, s = [0, 0, 0];
      for (let i = 0; i <= nu; i++) { if (largo(resta(P[a + i], P[a])) > 1e-6) junto = false; s = suma(s, N[a + i]); }
      if (junto) for (let i = 0; i <= nu; i++) N[a + i] = s;
    }
    if (fuera) { // orienta la cara: hacia un vector, o alejándose del centro
      const c = P.reduce((a, q) => suma(a, q, 1 / P.length), [0, 0, 0]);
      if (P.reduce((a, q, k) => a + punto(N[k], fuera === 'centro' ? resta(q, c) : fuera), 0) < 0) for (const n of N) { n[0] *= -1; n[1] *= -1; n[2] *= -1; }
    }
    P.forEach((q, k) => { const i = k % fila, j = (k / fila) | 0, w = uv ? uv(i, j) : [q[0], q[1] + q[2]]; this._v(p, q, unidad(normal ? normal(i, j, N[k]) : N[k]), w[0], w[1]); });
    p.idx.push(...tri.flat());
    return p;
  }

  /** Caja de cantos redondeados. paso: tamaño de las divisiones (para que la luz por vértice tenga detalle). inflar: abomba las caras. exacta: no simplificar al exportar. */
  redonda(p0, p1, radio, { paso = 0.14, seg = 3, inflar = 0, forma, veta, exacta = false } = {}) {
    if (!this.detalle) { seg = 1; if (!exacta) paso = inflar || forma ? 0.4 : 9; }
    const d = resta(p1, p0), r = Math.min(radio, d[0] / 2 - 1e-4, d[1] / 2 - 1e-4, d[2] / 2 - 1e-4), p = this.pieza();
    const ejes = d.map((l, e) => {
      const t = [], dentro = l - 2 * r, n = Math.max(1, Math.round(dentro / paso));
      for (let i = 0; i < seg; i++) t.push(p0[e] + r - r * Math.tan((Math.PI / 4) * (1 - i / seg)));
      for (let i = 0; i <= n; i++) t.push(p0[e] + r + (dentro * i) / n);
      for (let i = 1; i <= seg; i++) t.push(p1[e] - r + r * Math.tan((Math.PI / 4) * (i / seg)));
      return t;
    });
    veta ??= d[0] >= d[1] && d[0] >= d[2] ? 'a' : d[1] >= d[2] ? 'b' : 'c';
    const g = 'abc'.indexOf(veta), P = [], N = [], U = [], caras = [], des = this.piezas.length * 0.237;
    for (let e = 0; e < 3; e++) for (const s of [0, 1]) {
      const i = (e + 1) % 3, j = (e + 2) % 3, A = ejes[i], B = ejes[j], base = P.length;
      const [cu, cv] = g === i ? [j, i] : [i, j];
      for (const b of B) for (const a of A) {
        const q = [0, 0, 0]; q[e] = s ? p1[e] : p0[e]; q[i] = a; q[j] = b;
        const c = q.map((v, k) => Math.min(Math.max(v, p0[k] + r), p1[k] - r)), n = unidad(resta(q, c));
        let f = suma(c, n, r);
        if (inflar) {
          const k = (x, m) => 1 - (((x - (p0[m] + p1[m]) / 2) / (d[m] / 2)) ** 2);
          f = suma(f, [0, 1, 2].map((m) => n[m] * k(f[(m + 1) % 3], (m + 1) % 3) * k(f[(m + 2) % 3], (m + 2) % 3)), inflar);
        }
        if (forma) f = forma(f, n);
        P.push(f); N.push(n); U.push([q[cu] - p0[cu] + des, q[cv] - p0[cv] + des * 1.7]);
      }
      const lisa = !inflar && !forma && A.length === 2 * seg + 2 && B.length === 2 * seg + 2; // cara plana entera: carta propia
      for (let b = 0; b < B.length - 1; b++) for (let a = 0; a < A.length - 1; a++) {
        if (lisa && a === seg && b === seg) { const k = base + b * A.length + a, v = [k, k + 1, k + A.length + 1, k + A.length]; caras.push([v.map((m) => P[m]), N[k], v.map((m) => U[m])]); continue; }
        const k = base + b * A.length + a; p.idx.push(k, k + 1, k + A.length + 1, k, k + A.length + 1, k + A.length);
      }
    }
    const M = inflar || forma ? suavizar(P, p.idx, N) : N;
    P.forEach((q, k) => this._v(p, q, M[k], U[k][0], U[k][1]));
    for (const c of caras) this.quad(...c, { p });
    return p;
  }

  /** Cono o cilindro entre dos puntos. */
  cilindro(a, b, r0, r1 = r0, seg = 12, { tapas = true, trozos = 1 } = {}) {
    if (!this.detalle) seg = Math.max(5, Math.round(seg / 2));
    const p = this.pieza(), e = unidad(resta(b, a)), L = largo(resta(b, a));
    const u = unidad(cruz(e, Math.abs(e[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), w = cruz(e, u), inc = (r0 - r1) / L;
    const n = Math.max(trozos, Math.ceil(L / 0.35)), radial = (t) => suma([u[0] * Math.cos(t), u[1] * Math.cos(t), u[2] * Math.cos(t)], w, Math.sin(t));
    for (let j = 0; j <= n; j++) for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * 2 * Math.PI, d = radial(t), k = j / n;
      this._v(p, suma(suma(a, e, L * k), d, r0 + (r1 - r0) * k), unidad(suma(d, e, inc)), (i / seg) * 2 * Math.PI * Math.max(r0, r1), L * k);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < seg; i++) { const k = j * (seg + 1) + i; p.idx.push(k, k + 1, k + seg + 2, k, k + seg + 2, k + seg + 1); }
    if (tapas) for (const [c, r, s] of [[a, r0, -1], [b, r1, 1]]) if (r > 1e-4) {
      const n0 = [e[0] * s, e[1] * s, e[2] * s], m = this._v(p, c, n0, 0, 0);
      for (let i = 0; i <= seg; i++) { const t = (i / seg) * 2 * Math.PI; this._v(p, suma(c, radial(t), r), n0, Math.cos(t) * r, Math.sin(t) * r); }
      for (let i = 0; i < seg; i++) p.idx.push(m, m + 1 + i, m + 2 + i);
    }
    return p;
  }

  /** Tubo que sigue unos puntos. */
  tubo(puntos, r, seg = 8, { suave = 0 } = {}) {
    let c = puntos;
    if (!this.detalle) { seg = 5; suave = Math.min(suave, 1); }
    for (let k = 0; k < suave; k++) c = c.flatMap((q, i) => (i === c.length - 1 ? [q] : i === 0 ? [q, mezcla(q, c[1], i + 2 === c.length ? 0.5 : 0.75)] : [mezcla(q, c[i + 1], 0.25), ...(i + 2 === c.length ? [] : [mezcla(q, c[i + 1], 0.75)])]));
    let u = null; const marcos = c.map((q, i) => {
      const e = unidad(resta(c[Math.min(i + 1, c.length - 1)], c[Math.max(i - 1, 0)]));
      u = unidad(u ? suma(u, e, -punto(u, e)) : cruz(e, Math.abs(e[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
      return [u, cruz(e, u)];
    });
    return this.rejilla(seg, c.length - 1, (i, j) => { const t = (i / seg) * 2 * Math.PI, [a, b] = marcos[j]; return suma(suma(c[j], a, r * Math.cos(t)), b, r * Math.sin(t)); }, { cierraU: true });
  }

  /** Pieza torneada: perfil [[radio, alto], …] alrededor de un eje vertical. */
  torno(centro, perfil, seg = 24, opc = {}) {
    if (!this.detalle) seg = Math.max(8, Math.round(seg / 2));
    const filas = [];
    // aristas vivas: se repite el punto si el perfil gira mucho
    perfil.forEach((q, i) => {
      filas.push(q);
      if (i && i < perfil.length - 1) {
        const a = Math.atan2(q[1] - perfil[i - 1][1], q[0] - perfil[i - 1][0]), b = Math.atan2(perfil[i + 1][1] - q[1], perfil[i + 1][0] - q[0]);
        const g = Math.abs(((b - a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI); if (g > 0.75) filas.push(q);
      }
    });
    return this.rejilla(seg, filas.length - 1, (i, j) => { const t = (i / seg) * 2 * Math.PI; return [centro[0] + filas[j][0] * Math.cos(t), centro[1] + filas[j][0] * Math.sin(t), centro[2] + filas[j][1]]; }, { cierraU: true, ...opc });
  }

  /** Une anillos cerrados del mismo número de puntos. tapas: cierra el primero y el último. */
  anillos(secciones, { tapas = [true, true] } = {}) {
    const n = secciones[0].length;
    const s = [...secciones];
    const centro = (a) => a.reduce((q, v) => suma(q, v, 1 / n), [0, 0, 0]);
    this.rejilla(n, s.length - 1, (i, j) => s[j][i % n], { cierraU: true, fuera: 'centro' });
    for (const [k, a] of [[0, s[0]], [1, s[s.length - 1]]]) if (tapas[k]) {
      const c = centro(a), otro = centro(k ? s[s.length - 2] : s[1]);
      let m = [0, 0, 0]; a.forEach((q, i) => { m = suma(m, cruz(resta(q, c), resta(a[(i + 1) % n], c))); });
      m = unidad(m); if (punto(m, resta(c, otro)) < 0) m = m.map((v) => -v);
      const p = this.pieza(), i0 = this._v(p, c, m, 0, 0); a.forEach((q) => this._v(p, q, m, q[0], q[1]));
      for (let i = 0; i < n; i++) p.idx.push(i0, i0 + 1 + i, i0 + 1 + ((i + 1) % n));
    }
  }

  /** Triángulos sueltos ya calculados (modelos cargados). */
  malla({ pos, nor, uv, idx }) {
    const p = this.pieza();
    for (let i = 0; i < pos.length; i += 3) this._v(p, [pos[i], pos[i + 1], pos[i + 2]], [nor[i], nor[i + 1], nor[i + 2]], uv ? uv[(i / 3) * 2] : 0, uv ? uv[(i / 3) * 2 + 1] : 0);
    for (const k of idx) p.idx.push(k);
    return p;
  }
}

export const mezcla = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Normales medias juntando los puntos que coinciden. */
function suavizar(P, idx, guia) {
  const m = new Map(), k = P.map((q) => q.map((v) => Math.round(v * 2e4)).join());
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    let n = cruz(resta(P[b], P[a]), resta(P[c], P[a])); if (punto(n, guia[a]) < 0) n = n.map((v) => -v);
    for (const i of [a, b, c]) m.set(k[i], suma(m.get(k[i]) ?? [0, 0, 0], n));
  }
  return P.map((_, i) => unidad(m.get(k[i]) ?? guia[i]));
}

/** Anillo elíptico o en D alrededor de un centro, en planta. */
export const anillo = (cx, cy, z, rx, ry, n = 24, exp = 2) => Array.from({ length: n }, (_, i) => {
  const t = (i / n) * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t);
  return [cx + rx * Math.sign(c) * Math.abs(c) ** (2 / exp), cy + ry * Math.sign(s) * Math.abs(s) ** (2 / exp), z];
});
