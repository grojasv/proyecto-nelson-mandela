// Puertas interiores, puerta de entrada y carpintería exterior con vidrio, cajón y celosía.
/** Ejes de un muro: a = a lo largo, b = profundidad desde la cara `lado` hacia ese espacio, c = alto. */
function enMuro(o, h, haciaMas, fn) {
  const [x0, y0, x1, y1] = h.caja, enX = x1 - x0 > y1 - y0, s = haciaMas ? 1 : -1;
  const o0 = enX ? [x0, haciaMas ? y1 : y0, h.z[0]] : [haciaMas ? x1 : x0, y0, h.z[0]];
  o.local(o0, enX ? [1, 0, 0] : [0, 1, 0], enX ? [0, s, 0] : [s, 0, 0], [0, 0, 1], () => fn(enX ? x1 - x0 : y1 - y0, enX ? y1 - y0 : x1 - x0, enX));
}
const alMas = (piso, h, espacio) => { // ¿el espacio cae del lado + del muro?
  const e = piso.espacio.get(espacio), n = e.poligono.length, enX = h.caja[2] - h.caja[0] > h.caja[3] - h.caja[1];
  const k = enX ? 1 : 0, lim = e.poligono.map((p) => p[k]), c = (h.caja[k] + h.caja[k + 2]) / 2;
  return Math.max(...lim) - c > c - Math.min(...lim);
};

/** Junta de 3 mm dibujada sobre la cara: una raya con mipmaps, que de lejos se desvanece en vez de salir a trazos. n: hacia dónde mira. */
export function junta(o, a, b, n) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), e = [0, 1, 2].map((k) => (b[k] - a[k]) / l), w = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]], m = 0.012, p = (q, s) => [0, 1, 2].map((k) => q[k] + w[k] * s * m + n[k] * 0.0004);
  o.con('junta', '#4a4a4a', 0.9); o.quad([p(a, -1), p(a, 1), p(b, 1), p(b, -1)], n, [[0, 0], [1, 0], [1, l], [0, l]]);
}

export function manilla(o, x, y, z, s, lado) { // sobre una hoja: s = sentido de la palanca, lado = ±1 cara
  o.con('liso', '#b9bcbd', 0.28, 1);
  o.cilindro([x, y, z], [x, y + lado * 0.008, z], 0.026, 0.026, 20);
  o.cilindro([x, y + lado * 0.008, z], [x, y + lado * 0.045, z], 0.009, 0.009, 12);
  o.tubo([[x - s * 0.006, y + lado * 0.045, z], [x + s * 0.05, y + lado * 0.047, z], [x + s * 0.118, y + lado * 0.045, z]], 0.009, 10);
  o.cilindro([x, y, z - 0.085], [x, y + lado * 0.006, z - 0.085], 0.024, 0.024, 20);
}

function puerta(o, piso, h) {
  const hoja = h.hojas[0], blanco = piso.datos.acabados.lacadoBlanco.color;
  const espacio = h.une[0];
  o.en({ id: h.id, espacio, capa: 'fijo' });
  enMuro(o, h, alMas(piso, h, hoja.hacia), (W, D, enX) => {
    const alto = h.z[1] - h.z[0], c = (W - hoja.ancho) / 2, cz = alto - hoja.alto, t = 0.04, tp = h.tapeta, g = 0.012;
    const bisAlto = hoja.bisagra === (enX ? 'este' : 'sur'); // bisagra en el extremo + del muro
    o.con('liso', blanco, 0.42);
    // cerco
    o.caja([0, -D, 0], [c, 0, alto], { sin: ['-a', '-b', '+b', '-c', '+c'] }); o.caja([W - c, -D, 0], [W, 0, alto], { sin: ['+a', '-b', '+b', '-c', '+c'] });
    o.caja([c, -D, alto - cz], [W - c, 0, alto], { sin: ['-a', '+a', '-b', '+b', '+c'] });
    for (const [b, s] of [[0, 1], [-D, -1]]) { // cantos: solo lo que asoma de la tapeta, con más detalle de luz
      const u = c * 0.35, z = alto - cz * 0.35, q = (a0, a1, c0, c1) => o.quad([[a0, b, c0], [a1, b, c0], [a1, b, c1], [a0, b, c1]], [0, s, 0], [[a0, c0], [a1, c0], [a1, c1], [a0, c1]], { dens: 3 });
      q(u, c, 0, z); q(W - c, W - u, 0, z); q(c, W - c, alto - cz, z);
    }
    // tope de la hoja
    const tb = -t - 0.004;
    if (D > t + 0.02) for (const [a, b] of [[c, c + 0.012], [W - c - 0.012, W - c]]) o.caja([a, -D, 0], [b, tb, alto - cz], { sin: ['-c', '+c'] });
    if (D > t + 0.02) o.caja([c + 0.012, -D, alto - cz - 0.012], [W - c - 0.012, tb, alto - cz]);
    // tapetas por las dos caras
    for (const [b0, b1] of h.une[1] === null ? [[-0.001, g]] : [[-0.001, g], [-D - g, -D + 0.001]]) {
      const s = b1 > 0 ? '-b' : '+b';
      o.caja([-tp, b0, 0], [c * 0.35, b1, alto + tp], { sin: ['-c', s], dens: 2.5 }); o.caja([W - c * 0.35, b0, 0], [W + tp, b1, alto + tp], { sin: ['-c', s], dens: 2.5 });
      o.caja([c * 0.35, b0, alto - cz * 0.35], [W - c * 0.35, b1, alto + tp], { sin: [s, '-a', '+a'], dens: 2.5 });
    }
    // perfil metálico en el suelo donde cambia el solado
    if (h.une[1] && piso.espacio.get(h.une[0]).suelo !== piso.espacio.get(h.une[1]).suelo) { const b = h.une[1] === hoja.hacia ? 0 : -D; o.con('liso', '#b4b6b6', 0.35, 1); o.redonda([c, b - 0.014, 0], [W - c, b + 0.014, 0.003], 0.001, { seg: 1, paso: 9 }); }
    // hoja: gira sobre el canto de la bisagra
    const e = bisAlto ? -1 : 1, px = bisAlto ? W - c : c, abierta = hoja.apertura / 90, holgura = abierta ? -0.002 : 0, zm = h.principal ? 1.09 : 1.02;
    const giro = (hoja.apertura * Math.PI) / 180, cs = Math.cos(giro), sn = Math.sin(giro);
    o.local([px, 0, 0], [e * cs, sn, 0], [e * sn, -cs, 0], [0, 0, 1], () => {
      // aquí a = a lo largo de la hoja, b = grueso (0 = cara de la bisagra)
      const w = hoja.ancho - holgura, z0 = 0.007, z1 = hoja.alto - holgura;
      o.con('liso', blanco, 0.4);
      o.redonda([holgura, 0, z0], [w, t, z1], 0.001, { paso: 9, seg: 1 });
      manilla(o, w - 0.065, 0, zm, -1, -1); manilla(o, w - 0.065, t, zm, -1, 1);
      if (h.principal) {
        o.con('liso', '#b9bcbd', 0.25, 1); o.cilindro([w / 2, -0.004, 1.57], [w / 2, 0, 1.57], 0.013, 0.013, 20);
        o.con('liso', '#101214', 0.08); o.cilindro([w / 2, -0.005, 1.57], [w / 2, -0.004, 1.57], 0.007, 0.007, 16);
      }
      o.con('liso', '#b9bcbd', 0.3, 1);
      for (const z of [0.22, hoja.alto / 2, hoja.alto - 0.22]) o.cilindro([0, -0.006, z - 0.045], [0, -0.006, z + 0.045], 0.007, 0.007, 10);
      if (!abierta) { const n = [0, -1, 0]; junta(o, [0, 0, z0], [0, 0, z1], n); junta(o, [w, 0, z0], [w, 0, z1], n); junta(o, [0, 0, z1], [w, 0, z1], n); return; }
      o.con('liso', '#c9cbcb', 0.35, 1); o.caja([w - 0.0005, 0.009, 0.92], [w + 0.0008, 0.031, 1.12]); // frente de la cerradura
    });
  });
}

function vidrio(o, a0, a1, b, z0, z1) {
  o.con('vidrio', '#ffffff', 0.03);
  o.quad([[a0, b, z0], [a1, b, z0], [a1, b, z1], [a0, b, z1]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
}

function carpinteria(o, piso, h) {
  const col = piso.datos.acabados.carpinteria.color, M = h.marco, gris = '#17181a';
  o.en({ id: h.id, espacio: h.une[0], capa: 'fijo' });
  enMuro(o, h, alMas(piso, h, h.une[0]), (W, D, enX) => {
    const alto = h.z[1] - h.z[0], cajon = h.cajon || 0, f = 0.03, b0 = -0.105, b1 = -0.03, suelo = h.z[0] < 0.01, R = 0.5;
    const de0 = enX ? h.caja[0] : h.caja[1], zt = alto - cajon, base = suelo ? 0.018 : f;
    const negro = () => o.con('liso', col, R);
    // jambas pintadas ya las pone el muro; aquí: cajón, cerco, vierteaguas
    negro();
    if (cajon) {
      o.caja([0, -0.21, zt], [W, -0.012, alto], { sin: ['-a', '+a', '+c'] });
      o.con('liso', '#1c1816', 0.6); o.caja([0.004, -0.0125, zt + 0.014], [W - 0.004, -0.0105, zt + 0.017]); // junta del registro
      negro();
    }
    o.caja([0, b0, 0], [f, b1, zt], { sin: ['-a', '-c'] }); o.caja([W - f, b0, 0], [W, b1, zt], { sin: ['+a', '-c'] });
    o.caja([f, b0, zt - f], [W - f, b1, zt], { sin: ['-a', '+a'] }); o.caja([f, b0, 0], [W - f, suelo ? b1 + 0.02 : b1, base], { sin: ['-a', '+a', '-c'] });
    if (!suelo) { o.con('liso', '#b9b4aa', 0.7); o.caja([-0.0, -D - 0.03, -0.0], [W, b0, 0.022], { sin: ['-c'] }); }
    h.hojas.forEach((j, k) => {
      const a0 = (j.de - de0) + (k ? 0 : f), a1 = (j.a - de0) - (k === h.hojas.length - 1 ? f : 0), z0 = base, z1 = zt - f, g = 0.003;
      const bis = j.bisagra === (enX ? 'este' : 'sur') ? 1 : -1; // −1: bisagra en a0
      const marco = (w, y0, y1) => { // hoja en sus ejes: a de 0 a w, b grueso, c alto
        const Z0 = z0 + g, Z1 = z1 - g, r = 0.004;
        negro();
        for (const [p, q] of [[[g, y0, Z0], [M, y1, Z1]], [[w - M, y0, Z0], [w - g, y1, Z1]], [[M, y0, Z0], [w - M, y1, Z0 + M]], [[M, y0, Z1 - M], [w - M, y1, Z1]]]) { o.redonda(p, q, r, { seg: 1, paso: 9 }); }
        o.con('liso', gris, 0.7); const m = (y0 + y1) / 2; // junquillo
        for (const [p, q] of [[[M - 0.001, m - 0.012, Z0 + M], [M + 0.004, m + 0.012, Z1 - M]], [[w - M - 0.004, m - 0.012, Z0 + M], [w - M + 0.001, m + 0.012, Z1 - M]], [[M, m - 0.012, Z0 + M - 0.001], [w - M, m + 0.012, Z0 + M + 0.004]], [[M, m - 0.012, Z1 - M - 0.004], [w - M, m + 0.012, Z1 - M + 0.001]]]) o.caja(p, q);
        vidrio(o, M, w - M, m, Z0 + M, Z1 - M);
      };
      if (j.tipo === 'fija') { o.local([a0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], () => marco(a1 - a0, b0 + 0.005, b1)); return; }
      const w = a1 - a0, giro = (j.apertura * Math.PI) / 180, cs = Math.cos(giro), sn = Math.sin(giro), e = -bis, grueso = b1 + 0.012 - (b0 + 0.005);
      o.local([bis > 0 ? a1 : a0, b1 + 0.012, 0], [e * cs, sn, 0], [e * sn, -cs, 0], [0, 0, 1], () => {
        marco(w, 0, grueso);
        const mz = suelo ? 1.05 : z0 + (z1 - z0) * 0.45, x = w - M / 2; // manilla negra
        if (h.hojas.length === 1 || k === h.hojas.length - 1) {
          o.con('liso', '#0f1011', 0.4);
          o.redonda([x - 0.014, -0.01, mz - 0.035], [x + 0.014, 0, mz + 0.035], 0.004, { seg: 2 });
          o.cilindro([x, -0.01, mz], [x, -0.04, mz], 0.008, 0.008, 10);
          o.redonda([x - 0.011, -0.052, mz - 0.115], [x + 0.011, -0.038, mz + 0.012], 0.006, { seg: 2 });
        }
        o.con('liso', '#0f1011', 0.45);
        for (const z of [z0 + 0.12, z1 - 0.12]) o.cilindro([0.002, -0.006, z - 0.035], [0.002, -0.006, z + 0.035], 0.008, 0.008, 8);
      });
    });
    if (h.celosia) celosia(o, h.celosia, W, D, alto);
  });
}

function celosia(o, c, W, D, alto) {
  const fondo = 0.09, b0 = -D, b1 = -D + fondo, r = 0.026, g = c.agujero / 2, ns = 4;
  const na = Math.floor((W / 2 - g) / c.paso), nz = Math.floor((alto / 2 - g) / c.paso);
  o.con('liso', '#6a6660', 0.9);
  const esquina = []; // contorno del agujero, de 0 a 2π
  for (let q = 0; q < 4; q++) for (let k = 0; k <= ns; k++) { const t = (q + k / ns) * (Math.PI / 2), s = [[1, 1], [-1, 1], [-1, -1], [1, -1]][q]; esquina.push([s[0] * (g - r) + r * Math.cos(t), s[1] * (g - r) + r * Math.sin(t), Math.cos(t), Math.sin(t)]); }
  const n = esquina.length, A = [], Z = [];
  for (let i = -na; i <= na; i++) A.push(W / 2 + i * c.paso);
  for (let i = -nz; i <= nz; i++) Z.push(alto / 2 + i * c.paso);
  const lim = (L, i, fin) => [i ? (L[i - 1] + L[i]) / 2 : 0, i < L.length - 1 ? (L[i] + L[i + 1]) / 2 : fin];
  A.forEach((a, i) => Z.forEach((z, j) => {
    const [a0, a1] = lim(A, i, W), [z0, z1] = lim(Z, j, alto);
    const p = o.pieza();
    for (const [b, s] of [[b1, 1], [b0, -1]]) { // cara: abanico entre el agujero y el borde de la pieza
      const base = p.pos.length / 3;
      esquina.forEach(([x, y]) => o._v(p, [a + x, b, z + y], [0, s, 0], 0, 0));
      esquina.forEach(([x, y]) => { const k = Math.max(Math.abs(x), Math.abs(y)); o._v(p, [a + (x / k) * (x > 0 ? a1 - a : a - a0), b, z + (y / k) * (y > 0 ? z1 - z : z - z0)], [0, s, 0], 0, 0); });
      for (let k = 0; k < n; k++) { const m = (k + 1) % n; p.idx.push(base + k, base + m, base + n + m, base + k, base + n + m, base + n + k); }
    }
    const base = p.pos.length / 3;
    for (const b of [b0, b1]) esquina.forEach(([x, y, nx, ny]) => o._v(p, [a + x, b, z + y], [-nx, 0, -ny], 0, 0));
    for (let k = 0; k < n; k++) { const m = (k + 1) % n; p.idx.push(base + k, base + m, base + n + m, base + k, base + n + m, base + n + k); }
  }));
}

export function ponerHuecos(o, piso) {
  for (const h of piso.datos.huecos) if (h.tipo === 'puerta') puerta(o, piso, h); else if (h.hojas) carpinteria(o, piso, h);
}
