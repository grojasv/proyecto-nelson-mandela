// Puertas interiores, puerta de entrada y carpintería exterior con vidrio, cajón y celosía.
import { aLocal, aPlano, planta, dentroPoligono } from '../../nucleo/piso.js';
import { juntaDeSuelos } from './reforma.js';

// La caja de corte puede sobresalir del muro. La carpintería se apoya en
// las dos caras reales, medidas en el sistema local del hueco.
function apoyo(piso,h) {
  const m = piso.muro.get(h.muro);
  if (!m?.poligono && !h.giro) return h.caja;
  const c = [...h.caja], k = c[2]-c[0]>c[3]-c[1] ? 0 : 1, t = (c[k]+c[k+2])/2;
  const p = planta(m).map(v => aLocal(h,v)), cortes = [];
  p.forEach((v,i) => {
    const w = p[(i+1)%p.length];
    if ((v[k]>t) !== (w[k]>t)) cortes.push(v[1-k]+(t-v[k])*(w[1-k]-v[1-k])/(w[k]-v[k]));
  });
  if (cortes.length) { c[1-k] = Math.min(...cortes); c[3-k] = Math.max(...cortes); }
  return c;
}

/** Ejes de un muro: a = a lo largo, b = profundidad desde la cara `lado` hacia ese espacio, c = alto. */
function enMuro(o, piso, h, haciaMas, fn) {
  const [x0, y0, x1, y1] = apoyo(piso,h), enX = x1 - x0 > y1 - y0, s = haciaMas ? 1 : -1;
  const o0 = enX ? [x0, haciaMas ? y1 : y0, h.z[0]] : [haciaMas ? x1 : x0, y0, h.z[0]];
  o.local(o0, enX ? [1, 0, 0] : [0, 1, 0], enX ? [0, s, 0] : [s, 0, 0], [0, 0, 1], () => fn(enX ? x1 - x0 : y1 - y0, enX ? y1 - y0 : x1 - x0, enX));
}
const alMas = (piso, h, espacio) => { // ¿el espacio cae del lado + del muro?
  const e = piso.espacio.get(espacio ?? h.une[0]), enX = h.caja[2] - h.caja[0] > h.caja[3] - h.caja[1];
  const k = enX ? 1 : 0, lim = e.poligono.map((p) => aLocal(h,p)[k]), c = (h.caja[k] + h.caja[k + 2]) / 2;
  if (h.giro || h.esquina || piso.muro.get(h.muro)?.poligono) {
    const b = apoyo(piso,h), p = [(b[0]+b[2])/2,(b[1]+b[3])/2];
    for (const lado of [1,-1]) {
      p[k] = b[k+(lado>0 ? 2 : 0)] + lado*.002;
      if (dentroPoligono(e.poligono,...aPlano(h,p))) return lado>0;
    }
  }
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
  const hoja = h.hojas[0], ac = piso.datos.acabados, acabado = h.acabado ?? hoja.acabado ?? 'lacadoBlanco';
  const roble = ac[acabado]?.textura==='madera' || /roble|madera/i.test(acabado), vidrios = h.vidrios ?? hoja.vidrios ?? 0;
  const madera = r => roble ? o.con(ac[acabado]?.textura==='madera' ? acabado : 'madera', '#ffffff', ac[acabado]?.rugosidad ?? r) : o.con('liso', ac[acabado]?.color ?? '#f4f4f2', r);
  const espacio = h.une[0];
  o.en({ id: h.id, espacio, capa: 'fijo' });
  enMuro(o, piso, h, alMas(piso, h, hoja.hacia), (W, D, enX) => {
    const alto = h.z[1] - h.z[0], c = (W - hoja.ancho) / 2, cz = alto - hoja.alto, t = 0.04, tp = h.tapeta ?? .07, g = 0.012;
    const bisAlto = hoja.bisagra === (enX ? 'este' : 'sur'); // bisagra en el extremo + del muro
    madera(0.42);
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
    const e = bisAlto ? -1 : 1, px = bisAlto ? W - c : c, abierta = (hoja.apertura ?? 0) / 90, holgura = abierta ? -0.002 : 0, zm = h.principal ? 1.09 : 1.02;
    const giro = ((hoja.apertura ?? 0) * Math.PI) / 180, cs = Math.cos(giro), sn = Math.sin(giro);
    o.local([px, 0, 0], [e * cs, sn, 0], [e * sn, -cs, 0], [0, 0, 1], () => {
      // aquí a = a lo largo de la hoja, b = grueso (0 = cara de la bisagra)
      const w = hoja.ancho - holgura, z0 = 0.007, z1 = hoja.alto - holgura;
      madera(0.4);
      if (!vidrios) o.redonda([holgura, 0, z0], [w, t, z1], 0.001, { paso: 9, seg: 1, veta: roble ? 'a' : undefined });
      else {
        const a = .135, b = w-a, m = .095, alto = (z1-z0-.34-(vidrios-1)*m)/vidrios;
        const pieza = (x,u,z,v) => o.caja([x,0,z],[u,t,v],{ veta:'a', uvDe:[z,x] });
        pieza(holgura,a,z0,z1); pieza(b,w,z0,z1);
        let z = z0;
        for (let i=0; i<vidrios; i++) {
          const base = z+(i ? m : .20);
          madera(.4); pieza(a,b,z,base); z = base+alto;
          o.con('acido','#e2e8e4',.55); o.caja([a,.017,base],[b,.023,z],{ sin:['-a','+a','+c','-c'] });
        }
        madera(.4); pieza(a,b,z,z1);
      }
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

// Cruce de los ejes de los dos acristalamientos, expresado a lo largo
// del primero. Cada fijo acaba en el mismo poste, que se dibuja una vez.
function encuentro(piso,h) {
  const otra = piso.hueco.get(h.esquina);
  if (!otra) return null;
  const linea = v => {
    const c = apoyo(piso,v), k = c[2]-c[0]>c[3]-c[1] ? 0 : 1, mas = alMas(piso,v,v.une[0]);
    const b = c[1-k+(mas ? 2 : 0)] + (mas ? -.065 : .065);
    return [c[k],c[k+2]].map(a => aLocal(h,aPlano(v,k ? [b,a] : [a,b])));
  };
  const [a,b] = linea(h), [p,q] = linea(otra), k = Math.abs(b[0]-a[0])>Math.abs(b[1]-a[1]) ? 0 : 1;
  if (Math.abs(q[1-k]-p[1-k])<1e-8) return null;
  const x = p[k]+(a[1-k]-p[1-k])*(q[k]-p[k])/(q[1-k]-p[1-k])-a[k];
  return { x, inicio:x<(b[k]-a[k])/2, poste:h.id<otra.id };
}

function carpinteria(o, piso, h) {
  const corre = h.hojas.some(j => j.tipo==='corredera'), esquina = encuentro(piso,h);
  const col = piso.datos.acabados.carpinteria?.color ?? '#303337', M = h.marco ?? .07, gris = '#17181a';
  o.en({ id: h.id, espacio: h.une[0], capa: 'fijo' });
  enMuro(o, piso, h, alMas(piso, h, h.une[0]), (W, D, enX) => {
    const alto = h.z[1] - h.z[0], cajon = h.cajon || 0, f = 0.03, b0 = corre ? -.145 : -0.105, b1 = corre ? -.015 : -0.03, suelo = h.z[0] < 0.01, R = 0.5;
    const de0 = enX ? h.caja[0] : h.caja[1], zt = alto - cajon, base = corre ? .008 : suelo ? 0.018 : f;
    const izq = esquina?.inicio, der = esquina && !izq, L = izq ? esquina.x+.04 : f, U = der ? esquina.x-.04 : W-f;
    const negro = () => o.con('liso', col, R, corre ? .4 : 0);
    // jambas pintadas ya las pone el muro; aquí: cajón, cerco, vierteaguas
    negro();
    if (cajon) {
      o.caja([0, -0.21, zt], [W, -0.012, alto], { sin: ['-a', '+a', '+c'] });
      o.con('liso', '#1c1816', 0.6); o.caja([0.004, -0.0125, zt + 0.014], [W - 0.004, -0.0105, zt + 0.017]); // junta del registro
      negro();
    }
    if (esquina?.poste) o.caja([esquina.x-.04,-.105,0],[esquina.x+.04,-.025,zt]);
    if (!izq) o.caja([0, b0, 0], [f, b1, zt], { sin: ['-a', '-c'] });
    if (!der) o.caja([W - f, b0, 0], [W, b1, zt], { sin: ['+a', '-c'] });
    o.caja([L, b0, zt - f], [U, b1, zt], { sin: ['-a', '+a'] });
    const pie = { sin: ['-a', '+a', '-c'] };
    if (suelo && esquina) o.caja([izq ? L : 0, b0, 0], [der ? U : W, .002, base], pie); // sin otra estancia detrás, llega a ras de la pared: no queda canto de forjado a la vista
    else o.caja([L, b0, 0], [U, suelo ? b1 + 0.02 : b1, base], pie);
    if (!suelo) { o.con('liso', '#b9b4aa', 0.7); o.caja([-0.0, -D - 0.03, -0.0], [W, b0, 0.022], { sin: ['-c'] }); }
    const pista = i => b1-.032-i*.065;
    if (corre) for (const i of [0,1]) {
      o.con('liso','#83878b',.32,.65);
      o.caja([L,pista(i)-.003,base],[U,pista(i)+.003,base+.006]);
    }
    h.hojas.forEach((j, k) => {
      // En esquina la caja de corte atraviesa el testero entero, más allá de la hoja.
      const inicio = (izq && !k) || Math.abs(j.de-de0)<1e-5;
      const fin = (der && k===h.hojas.length-1) || Math.abs(j.a-de0-W)<1e-5;
      // Los perfiles de encuentro de dos correderas cerradas solapan en planta.
      const solape = t => corre && h.hojas.some(v=>v!==j && (v.de===t || v.a===t)) ? M*.45 : 0;
      const a0 = inicio ? L : j.de-de0-solape(j.de), a1 = fin ? U : j.a-de0+solape(j.a), z1 = zt-f, g = 0.003;
      let z0 = base;
      const bis = j.bisagra === (enX ? 'este' : 'sur') ? 1 : -1; // −1: bisagra en a0
      const marco = (w, y0, y1, desde=z0, hasta=z1) => { // hoja en sus ejes: a de 0 a w, b grueso, c alto
        const Z0 = desde + g, Z1 = hasta - g, r = 0.004;
        negro();
        for (const [p, q] of [[[g, y0, Z0], [M, y1, Z1]], [[w - M, y0, Z0], [w - g, y1, Z1]], [[M, y0, Z0], [w - M, y1, Z0 + M]], [[M, y0, Z1 - M], [w - M, y1, Z1]]]) { o.redonda(p, q, r, { seg: 1, paso: 9 }); }
        o.con('liso', gris, 0.7); const m = (y0 + y1) / 2; // junquillo
        for (const [p, q] of [[[M - 0.001, m - 0.012, Z0 + M], [M + 0.004, m + 0.012, Z1 - M]], [[w - M - 0.004, m - 0.012, Z0 + M], [w - M + 0.001, m + 0.012, Z1 - M]], [[M, m - 0.012, Z0 + M - 0.001], [w - M, m + 0.012, Z0 + M + 0.004]], [[M, m - 0.012, Z1 - M - 0.004], [w - M, m + 0.012, Z1 - M + 0.001]]]) o.caja(p, q);
        vidrio(o, M, w - M, m, Z0 + M, Z1 - M);
      };
      const fijo = (z,alto) => {
        if ((inicio && izq) || (fin && der)) {
          const a = a0+(izq ? 0 : M), b = a1-(der ? 0 : M);
          negro();
          if (!izq) o.caja([a0,b0,z],[a,b1,alto]);
          if (!der) o.caja([b,b0,z],[a1,b1,alto]);
          for (const c of [z,alto-M]) o.caja([a,b0,c],[b,b1,c+M]);
          vidrio(o,a,b,-.065,z+M,alto-M);
        } else o.local([a0,0,0],[1,0,0],[0,1,0],[0,0,1],()=>marco(a1-a0,b0+.005,b1,z,alto));
      };
      if (j.travesano) {
        const z = j.travesano-h.z[0];
        fijo(z0,z); z0=z;
      }
      if (j.tipo === 'corredera') {
        const y = pista(j.carril ?? k%2), x = inicio ? a0+M/2 : a1-M/2;
        o.local([a0,0,0],[1,0,0],[0,1,0],[0,0,1],()=>marco(a1-a0,y-.027,y+.027));
        o.con('liso',gris,.33,.4);
        o.redonda([x-.012,y+.026, .95],[x+.012,y+.033,1.15],.003,{seg:1});
        return;
      }
      if (j.tipo === 'fija') return fijo(z0,z1);
      const w = a1 - a0, giro = ((j.apertura ?? 0) * Math.PI) / 180, cs = Math.cos(giro), sn = Math.sin(giro), e = -bis, grueso = b1 + 0.012 - (b0 + 0.005);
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
  for (const h of piso.datos.huecos) if (h.junta) juntaDeSuelos(o, piso, h);
  for (const h of piso.datos.huecos) if (h.hojas) o.enPlanta(h, () => {
    if (h.tipo === 'puerta') puerta(o,piso,h);
    else carpinteria(o,piso,h);
  });
}
