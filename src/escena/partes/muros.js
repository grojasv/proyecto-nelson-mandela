// Muros, suelos, techos y zócalos: la superficie vista de la unión de todas las cajas del piso.
// Las caras que se tocan desaparecen y las que siguen en el mismo plano se juntan, así no hay costuras ni caras dobles.
import { alBorde, dentroPoligono, dentroCaja, planta, aLocal, recto } from '../../nucleo/piso.js';

const E = 1e-4;
const unicos = (l) => [...l].sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 2e-4);

/** Junta celdas iguales de una rejilla en rectángulos grandes. */
function juntar(S, T, clase) {
  const ns = S.length - 1, nt = T.length - 1, usado = new Uint8Array(ns * nt), r = [];
  const igual = (i, j, c) => i < ns && j < nt && !usado[j * ns + i] && clase[j * ns + i] === c;
  const crecer = (i, j, c, primeroS) => {
    let a = 1, b = 1;
    const cabeS = () => { for (let k = 0; k < b; k++) if (!igual(i + a, j + k, c)) return false; return true; };
    const cabeT = () => { for (let k = 0; k < a; k++) if (!igual(i + k, j + b, c)) return false; return true; };
    if (primeroS) { while (cabeS()) a++; while (cabeT()) b++; } else { while (cabeT()) b++; while (cabeS()) a++; }
    return [a, b, (S[i + a] - S[i]) * (T[j + b] - T[j])];
  };
  for (let j = 0; j < nt; j++) for (let i = 0; i < ns; i++) {
    const c = clase[j * ns + i];
    if (!c || usado[j * ns + i]) continue;
    const u = crecer(i, j, c, true), v = crecer(i, j, c, false), [a, b] = u[2] >= v[2] ? u : v;
    for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) usado[(j + y) * ns + i + x] = 1;
    r.push({ s: [S[i], S[i + a]], t: [T[j], T[j + b]], clase: c });
  }
  return r;
}

/** Descompone un polígono de lados rectos en rectángulos. */
export function rectangulos(pol) {
  const X = unicos(pol.map((p) => p[0])), Y = unicos(pol.map((p) => p[1])), c = [];
  for (let j = 0; j < Y.length - 1; j++) for (let i = 0; i < X.length - 1; i++) c.push(dentroPoligono(pol, (X[i] + X[i + 1]) / 2, (Y[j] + Y[j + 1]) / 2) ? 'x' : '');
  return juntar(X, Y, c).map((r) => [r.s[0], r.t[0], r.s[1], r.t[1]]);
}

/**
 * Caras vistas de una unión de cajas. clasificar(punto justo fuera, normal, caja) → texto de clase o ''.
 * Devuelve [{ e: eje 0..2, signo, plano, s, t, clase }]; s y t son los ejes (e+1)%3 y (e+2)%3.
 */
export function carasVistas(cajas, tapan, clasificar, cortes = [[], [], []]) {
  const r = [];
  for (let e = 0; e < 3; e++) for (const signo of [-1, 1]) {
    const i = (e + 1) % 3, j = (e + 2) % 3, planos = new Map();
    for (const c of cajas) { const v = signo > 0 ? c[1][e] : c[0][e], k = Math.round(v / E); if (!planos.has(k)) planos.set(k, { v, l: [] }); planos.get(k).l.push(c); }
    for (const { v, l } of planos.values()) {
      const fuera = tapan.filter((c) => (signo > 0 ? c[0][e] <= v + E && c[1][e] > v + 1e-3 : c[1][e] >= v - E && c[0][e] < v - 1e-3));
      const lim = (k) => [Math.min(...l.map((c) => c[0][k])), Math.max(...l.map((c) => c[1][k]))];
      const coord = (k) => { const [a, b] = lim(k); return unicos([...[...l, ...fuera].flatMap((c) => [c[0][k], c[1][k]]), ...cortes[k]].filter((x) => x >= a - E && x <= b + E)); };
      const S = coord(i), T = coord(j), clase = [];
      for (let y = 0; y < T.length - 1; y++) for (let x = 0; x < S.length - 1; x++) {
        const s = (S[x] + S[x + 1]) / 2, t = (T[y] + T[y + 1]) / 2, en = (c) => s > c[0][i] && s < c[1][i] && t > c[0][j] && t < c[1][j];
        const mia = l.find(en); let c = '';
        if (mia && !fuera.some(en)) { const q = [0, 0, 0]; q[e] = v + signo * 2e-3; q[i] = s; q[j] = t; const n = [0, 0, 0]; n[e] = signo; c = clasificar(q, n, mia); }
        clase.push(c);
      }
      for (const m of juntar(S, T, clase)) r.push({ e, signo, plano: v, ...m });
    }
  }
  return r;
}

/** Acabado de la pared de una estancia según hacia dónde mira: la del norte mira al sur, etc. */
const paredDe = (e, [x, y]) => e.paredesDe?.[Math.abs(x) > Math.abs(y) ? (x > 0 ? 'oeste' : 'este') : y > 0 ? 'norte' : 'sur'] ?? e.paredes;

/** Acabado de una pared justo delante de un punto: el de su estancia o, tras el falso techo y en los huecos, pintura. */
export const clasePared = (piso, [x, y, z]) => { const e = piso.datos.espacios.find((k) => k.paredes === 'azulejo' && z < k.techo.z && dentroPoligono(k.poligono, x, y)); return e ? 'azulejo' : 'blanco'; };

/** Dibuja una cara de carasVistas con el acabado `sup`. */
function acabado(o, sup, ac, luz) {
  const textura = ac[sup]?.textura ?? sup;
  if (ac[sup] && ['azulejo', 'gres', 'roble', 'gresExterior', 'madera'].includes(textura))
    o.con(sup, '#ffffff', ac[sup].rugosidad ?? { azulejo: 0.32, gres: 0.5, gresExterior: 0.7, roble: 0.62, madera: 0.5 }[textura]);
  else o.con('liso', { fachada: '#e6e3dc', canto: '#d9d5cd', corte: '#aaa59d' }[sup] ?? ac.blanco?.color ?? '#f5f4f0', 0.92);
  if (luz) o.ac.emite = luz;
}
export function pintarCara(o, c, sup, ac, { luz = 0, dens = 1 } = {}) {
  acabado(o, sup, ac, luz);
  const i = (c.e + 1) % 3, j = (c.e + 2) % 3, n = [0, 0, 0]; n[c.e] = c.signo;
  const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => { const p = [0, 0, 0]; p[c.e] = c.plano; p[i] = c.s[u]; p[j] = c.t[v]; return p; });
  o.quad(q, n, q.map((p) => (c.e === 2 ? [p[0], p[1]] : c.e === 0 ? [p[1], p[2]] : [p[0], p[2]])), { dens });
}

const caja3 = (c, z) => [[c[0], c[1], z[0]], [c[2], c[3], z[1]]];

export function volumenes(piso) {
  const { datos } = piso, H = datos.alturas.libre.valor, F = datos.alturas.forjado.valor;
  const muros = piso.solidos.map((s) => caja3(s.caja, s.z));
  const falsos = piso.falsosTechos.flatMap((f) => rectangulos(f.poligono).map((c) => caja3(c, f.z)));
  const huella = [...datos.muros.map((m) => m.caja), ...datos.espacios.filter((e) => !e.exterior).flatMap((e) => rectangulos(e.poligono))];
  return { muros, falsos, suelo: huella.map((c) => caja3(c, [-F, 0])), cubierta: huella.map((c) => caja3(c, [H, H + F])) };
}


export function oblicuo({ datos, falsosTechos }) {
  return datos.muros.some(m => !recto(m)) || datos.huecos.some(h => h.giro) ||
    [...datos.espacios, ...falsosTechos].some(({ poligono: p, giro }) => giro ||
      p.some(([x,y], i) => { const [u,v] = p[(i+1)%p.length]; return x !== u && y !== v; }));
}

export function ponerMuros(o, piso) {
  if (oblicuo(piso)) return ponerPrismas(o, piso);
  const { datos } = piso, ac = datos.acabados, V = volumenes(piso), todo = [...V.muros, ...V.falsos, ...V.suelo, ...V.cubierta];
  const dentro = datos.espacios.filter((e) => !e.exterior);
  const cortes = [0, 1].map((k) => dentro.flatMap((e) => e.poligono.map((p) => p[k]))); cortes.push([]);
  const sala = (x, y) => dentro.find((e) => dentroPoligono(e.poligono, x, y));
  const huecoEn = (x, y, z) => datos.huecos.find((h) => dentroCaja(h.caja, x, y) && z > h.z[0] && z < h.z[1]);
  const donde = ([x, y, z], n = [0, 0]) => {
    const e = sala(x, y); if (e) return { e: e.id, sup: paredDe(e, n) };
    const h = huecoEn(x, y, z); if (h) return { e: h.une[0], sup: 'blanco', h };
    return { e: 'fuera', sup: 'fachada' };
  };
  const pintar = (caras, capaDe, luz) => {
    for (const c of caras) {
      const [espacio, sup] = c.clase.split('|');
      o.en({ id: sup, espacio, capa: capaDe(c, sup) });
      pintarCara(o, c, sup, ac, { luz, dens: espacio === 'fuera' ? 0.15 : 1 });
    }
  };
  const clase = ([x, y, z], n) => {
    const d = donde([x, y, z], n);
    if (n[2] > 0) { // suelos
      if (Math.abs(z) < 0.01) return d.e === 'fuera' ? '' : `${d.e}|${piso.espacio.get(d.e).suelo}`;
      return d.e === 'fuera' ? 'fuera|canto' : `${d.e}|blanco`;
    }
    if (n[2] < 0) return z < -0.1 ? 'fuera|canto' : d.e === 'fuera' ? '' : `${d.e}|techo`;
    if (d.e === 'fuera') return z < 0 || z > datos.alturas.libre.valor ? 'fuera|canto' : 'fuera|fachada';
    return `${d.e}|${d.sup}`;
  };
  // 1) Lo que se ve estando dentro
  const H = datos.alturas.libre.valor;
  const deTecho = [...V.falsos, ...V.cubierta];
  const enMuros = carasVistas([...V.muros, ...V.suelo], todo, clase, cortes);
  pintar(enMuros, () => 'fijo');
  pintar(carasVistas(deTecho, todo, clase, cortes), () => 'techo');
  // 2) Lo que aparece al quitar los techos: franjas de muro tras los falsos techos y el corte de los muros
  const sinTecho = carasVistas(V.muros, [...V.muros, ...V.suelo], (p, n) => {
    if (n[2] > 0 && p[2] > H - 0.01) return 'fuera|corte';
    const tapado = V.falsos.some((c) => [0, 1, 2].every((k) => p[k] > c[0][k] && p[k] < c[1][k]));
    return tapado ? `${donde(p).e}|blanco` : '';
  }, [cortes[0], cortes[1], piso.falsosTechos.map((f) => f.z[0])]);
  pintar(sinTecho, () => 'corte', 0.75);

  // Zócalo
  const zh = datos.alturas.zocalo.valor, g = 0.012;
  const estorbos = [
    ...datos.huecos.filter((h) => h.tapeta).map((h) => { const t = h.tapeta, x = h.caja[2] - h.caja[0] > h.caja[3] - h.caja[1]; return x ? [h.caja[0] - t, h.caja[1] - 0.05, h.caja[2] + t, h.caja[3] + 0.05] : [h.caja[0] - 0.05, h.caja[1] - t, h.caja[2] + 0.05, h.caja[3] + t]; }),
    ...datos.equipamiento.filter((q) => q.z[0] < zh || ['muebleBajo', 'horno'].includes(q.tipo)).map((q) => q.caja),
    ...datos.huecos.filter((h) => h.cajon !== undefined).map((h) => h.caja),
  ];
  const macizo = (x, y) => V.muros.some((c) => x > c[0][0] && x < c[1][0] && y > c[0][1] && y < c[1][1] && c[0][2] < 0.01);
  for (const c of enMuros) {
    if (c.e === 2) continue;
    const [esp] = c.clase.split('|'), sp = piso.espacio.get(esp);
    if (!sp || sp.suelo !== 'roble' || sp.parteDe) continue;
    const alto = c.e === 0 ? c.t : c.s, lado = c.e === 0 ? c.s : c.t; // e=0: s=y,t=z; e=1: s=z,t=x
    if (alto[0] > E) continue;
    const pon = (l, f) => (c.e === 0 ? [f, l] : [l, f]);
    let tramos = [[...lado]];
    for (const q of estorbos) {
      const [px, py] = pon((lado[0] + lado[1]) / 2, c.plano + c.signo * 0.006), k = c.e;
      if (k === 0 ? px < q[0] || px > q[2] : py < q[1] || py > q[3]) continue;
      const a = k === 0 ? q[1] : q[0], b = k === 0 ? q[3] : q[2];
      tramos = tramos.flatMap(([u, v]) => (b <= u || a >= v ? [[u, v]] : [[u, Math.max(u, a)], [Math.min(v, b), v]].filter(([m, n]) => n - m > 0.004)));
    }
    o.en({ id: 'zocalo', espacio: esp, capa: 'fijo' }).con('liso', ac.lacadoBlanco.color, 0.45);
    for (let [u, v] of tramos) {
      const libre = (l, s) => !macizo(...pon(l + s * 0.004, c.plano - c.signo * 0.004)) && !macizo(...pon(l + s * 0.004, c.plano + c.signo * 0.004));
      if (libre(u, -1) && Math.abs(u - lado[0]) < E) u -= g; if (libre(v, 1) && Math.abs(v - lado[1]) < E) v += g;
      const f0 = c.signo > 0 ? c.plano : c.plano - g, f1 = f0 + g;
      const [x0, y0] = pon(u, f0), [x1, y1] = pon(v, f1);
      o.caja([x0, y0, 0], [x1, y1, zh], { sin: ['-c', (c.signo > 0 ? '-' : '+') + 'ab'[c.e]] });
    }
  }
  // Solado de la terraza
  for (const e of datos.espacios.filter((k) => k.exterior)) for (const [x0, y0, x1, y1] of rectangulos(e.poligono)) {
    o.en({ id: e.id, espacio: e.id, capa: 'fijo' }).con(e.suelo, '#ffffff', 0.7);
    o.quad([[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]], [0, 0, 1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
  }
}

// Barrido en planta. Entre dos vértices o cruces consecutivos las aristas
// conservan su orden. Cada par delimita un trapecio (a veces triangular).
// Las dos franjas comparten TODOS los nodos de su frontera, incluso en las T.
const EPS = 1e-8;
const niveles = (valores,tol=EPS) => valores.sort((a,b) => a-b).filter((v,i,l) => !i || v-l[i-1] > tol);
function celdas(poligonos, clasificar) {
  const xs = [], aristas = [];
  for (const pol of poligonos) pol.forEach(([x,y], i) => {
    const [u,v] = pol[(i+1)%pol.length];
    xs.push(x);
    if (Math.abs(u-x) < EPS) return;
    const m = (v-y)/(u-x), a = Math.min(x,u), b = Math.max(x,u), en = t => y + (t-x)*m;
    for (const r of aristas) {
      const l = Math.max(a,r.a), h = Math.min(b,r.b);
      if (h <= l || r.m === m) continue;
      const t = l + (r.en(l)-en(l))/(m-r.m);
      if (t > l && t < h) xs.push(t);
    }
    aristas.push({ a,b,m,en });
  });
  const cortes = niveles(xs).map(x => {
    // Más holgura que en x: en una arista casi paralela a y, un pelo en x son muchos en y.
    const ys = niveles(aristas.filter(r => x >= r.a-EPS && x <= r.b+EPS).map(r => r.en(x)),1e-6);
    return { x, puntos: ys.map(y => [x,y]) };
  });
  // Cada arista pasa por un nodo del corte, el más cercano. Así dos celdas vecinas usan
  // siempre los mismos nodos, aunque haya aristas casi pegadas (redondeos del plano).
  const nodo = ({x,puntos}, r) => {
    const y = r.en(x); let k = 0;
    puntos.forEach((p,i) => { if (Math.abs(p[1]-y) < Math.abs(puntos[k][1]-y)) k = i; });
    return k;
  };
  const lista = [];
  for (let i=1; i<cortes.length; i++) {
    const a = cortes[i-1], b = cortes[i], x = (a.x+b.x)/2;
    const activas = aristas.filter(r => r.a < x && x < r.b).map(r => ({ y:r.en(x), a:nodo(a,r), b:nodo(b,r) })).sort((r,s) => r.y-s.y);
    for (let j=1; j<activas.length; j++) {
      const r = activas[j-1], s = activas[j];
      const pol = [...a.puntos.slice(r.a,s.a+1).reverse(), ...b.puntos.slice(r.b,s.b+1)];
      if (pol.length < 3) continue; // las dos aristas se han fundido: no queda superficie
      const datos = clasificar(x, (s.y+r.y)/2);
      if (datos) lista.push({ pol, datos });
    }
  }
  return lista;
}

/** Frontera de la unión. Las columnas vecinas comparten la misma división en altura.
 * Una cara de muro tapada solo por techo se reserva para el corte de la maqueta. */
function frontera(celdas, z, cara, recortar = false) {
  // Si se retira la fachada quedan a la vista su base y los testeros de
  // los muros contiguos. Solo se encienden al mirar desde ese lado.
  function visible(a,b) {
    return a && (!b || (!a.techo && (b.techo || (recortar && b.retirar && b.retirar!==a.retirar))));
  }
  const lados = new Map();
  for (const {pol, datos} of celdas) {
    for (let i=0; i<z.length; i++) {
      const abajo = datos[i-1], arriba = datos[i];
      if (abajo === arriba) continue;
      const tapa = (a,b,s) => {
        if (visible(a,b)) cara(a, !!b, pol.map(p => [...p,z[i]]), [0,0,s], b?.retirar);
      };
      tapa(abajo,arriba,1); tapa(arriba,abajo,-1);
    }
    pol.forEach((p,i) => {
      const q = pol[(i+1)%pol.length], k = p+';'+q;
      lados.set(k, { p,q,datos });
    });
  }
  for (const {p,q,datos} of lados.values()) {
    const vecino = lados.get(q+';'+p)?.datos;
    const dx = q[0]-p[0], dy = q[1]-p[1], l = Math.hypot(dx,dy);
    datos.forEach((a,i) => {
      const b = vecino?.[i];
      if (!visible(a,b)) return;
      cara(a, !!b, [[...p,z[i]],[...q,z[i]],[...q,z[i+1]],[...p,z[i+1]]], [dy/l,-dx/l,0], b?.retirar);
    });
  }
}

// Una sola proyección métrica por paño, con sus cartas rectangulares para el horno. Una carta
// puede llevar muchos triángulos y huecos dentro; si queda casi vacía (un anillo de rodapié, dos
// trozos de pared alejados), se parte para no gastar mapa en aire.
const LLENA = .55;
/** Dirección del lado más largo de un contorno, siempre con el mismo sentido. */
function direccionLarga(pol) {
  let m = [0,0];
  pol.forEach((p,i) => { const q = pol[(i+1)%pol.length], v = [q[0]-p[0],q[1]-p[1]]; if (Math.hypot(...v)>Math.hypot(...m)) m = v; });
  const l = Math.hypot(...m)*(m[0]<-1e-6 || (Math.abs(m[0])<1e-6 && m[1]<0) ? -1 : 1);
  return m.map(v=>v/l);
}
function paneles(o) {
  const grupos = new Map();
  /** largo: dirección en planta de una tira horizontal, para que su carta la siga. */
  function agregar(q,n,uv,dens=1,largo=[1,0]) {
    const d = n.reduce((s,v,i) => s+v*q[0][i],0);
    const u = n[2] ? [...largo,0] : [-n[1],n[0],0], v = n[2] ? [-largo[1],largo[0],0] : [0,0,1];
    const clave = [o.ctx.id,o.ctx.espacio,o.ctx.capa,o.ctx.retirar,o.ctx.mostrar,o.ac.mat,...[...n,d,...largo].map(v => Math.round(v*1e6))].join('|');
    if (!grupos.has(clave)) grupos.set(clave, { p:o.pieza(), dens, origen:q[0], u, v, celdas:[] });
    const { p, origen, celdas } = grupos.get(clave), desde = p.pos.length/3;
    const vertice = v => o._v(p,v,n,...uv(v));
    const indices = q.map(vertice);
    if (n[2] && q.length>3) {
      // Abanico interior para conservar los puntos colineales de los dos lados.
      const centro = vertice(q[0].map((_,k) => q.reduce((s,v) => s+v[k],0)/q.length));
      indices.forEach((v,i) => p.idx.push(centro,v,indices[(i+1)%q.length]));
    } else {
      p.idx.push(...indices.slice(0,3));
      if (q.length===4) p.idx.push(indices[0],indices[2],indices[3]);
    }
    const eje = e => q.map(c => e[0]*(c[0]-origen[0])+e[1]*(c[1]-origen[1])+e[2]*(c[2]-origen[2])), a = eje(u), b = eje(v);
    celdas.push({ desde, hasta:p.pos.length/3, x:Math.min(...a), X:Math.max(...a), y:Math.min(...b), Y:Math.max(...b),
      area:Math.abs(a.reduce((s,x,i) => { const j=(i+1)%a.length; return s+x*b[j]-a[j]*b[i]; },0))/2 });
  }
  const unir = (r,c) => ({ x:Math.min(r.x,c.x), X:Math.max(r.X,c.X), y:Math.min(r.y,c.y), Y:Math.max(r.Y,c.Y) });
  const marco = l => l.reduce(unir), ocupa = r => (r.X-r.x)*(r.Y-r.y);
  /** Parte las celdas por donde más superficie de carta se ahorra, mientras compense. */
  function partir(l) {
    const total = ocupa(marco(l));
    if (l.length<2 || l.reduce((s,c)=>s+c.area,0) > LLENA*total) return [l];
    let mejor;
    for (const k of ['X','Y']) {
      const orden = [...l].sort((a,b) => a[k]-b[k]), tras = [];
      for (let i=orden.length, r; i-->1;) tras[i] = r = r ? unir(r,orden[i]) : orden[i];
      for (let i=1, r=orden[0]; i<orden.length; r=unir(r,orden[i++])) {
        if (orden[i][k]-orden[i-1][k] < EPS) continue;
        const area = ocupa(r)+ocupa(tras[i]);
        if (!mejor || area<mejor.area) mejor = { area, orden, i };
      }
    }
    return mejor && mejor.area<.9*total ? [...partir(mejor.orden.slice(0,mejor.i)),...partir(mejor.orden.slice(mejor.i))] : [l];
  }
  function cartas() {
    for (const {p,dens,origen,u,v,celdas} of grupos.values()) {
      if (p.emite || !o.detalle) continue;
      for (const l of partir(celdas)) {
        const {x,X,y,Y} = marco(l), w = X-x, h = Y-y;
        if (Math.max(w,h)<.3 || Math.min(w,h)<.004) continue;
        const esquinas = [[x,y],[X,y],[X,Y],[x,Y]].map(([a,b]) => origen.map((k,i) => k+a*u[i]+b*v[i]));
        const vertices = l.flatMap(c => Array.from({ length:c.hasta-c.desde },(_,i) => c.desde+i));
        const en = (e,i) => e[0]*(p.pos[i*3]-origen[0])+e[1]*(p.pos[i*3+1]-origen[1])+e[2]*(p.pos[i*3+2]-origen[2]);
        p.cartas.push({ v:vertices[0], vertices, w, h, dens, marco:esquinas, uv:vertices.map(i => [(en(u,i)-x)/w,(en(v,i)-y)/h]) });
      }
    }
  }
  return { agregar, cartas };
}

// En una ventana de esquina la jamba puede acabar contra un pilar que
// no está a escuadra. El remate triangular une el marco al pilar.
function remates(piso) {
  const piezas = [];
  for (const h of piso.datos.huecos.filter(h=>h.esquina)) {
    const m = piso.muro.get(h.muro), pol = planta(m);
    for (const pilar of piso.datos.muros.filter(p=>p.tipo==='pilar')) {
      const borde = planta(pilar);
      pol.forEach((p,i)=>{
        const q = pol[(i+1)%pol.length], a = alBorde(borde,...p), b = alBorde(borde,...q);
        if (Math.min(a.d,b.d)>EPS || Math.max(a.d,b.d)>(h.marco ?? .07) || Math.max(a.d,b.d)<EPS) return;
        const r = a.d>b.d ? a.p : b.p;
        if (Math.abs((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]))<EPS) return;
        piezas.push({muro:m.id, poligono:[p,q,r], z:m.z, tipo:m.tipo});
      });
    }
  }
  return piezas;
}

// Se pregunta por miles de puntos: antes de recorrer un contorno se mira si el punto cae en su caja.
const cajas = new WeakMap();
function enCaja(pol,x,y,m=0) {
  let c = cajas.get(pol);
  if (!c) { const [xs,ys] = [0,1].map(k => pol.map(p => p[k])); cajas.set(pol,c = [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]); }
  return x>=c[0]-m && y>=c[1]-m && x<=c[2]+m && y<=c[3]+m;
}
const dentro = (pol,x,y) => enCaja(pol,x,y) && dentroPoligono(pol,x,y);
const junto = (pol,x,y,m) => enCaja(pol,x,y,m) && alBorde(pol,x,y).d < m;

export function ponerPrismas(o,piso,exportar=false) {
  const espacioEn = (x,y) => piso.datos.espacios.find(e => dentro(e.poligono,x,y)) ?? piso.espacioEn(x,y);
  const { datos, falsosTechos } = piso, ac = datos.acabados, H = datos.alturas.libre.valor, F = exportar ? .02 : datos.alturas.forjado.valor;
  // Las losas exteriores participan en la unión para que no se duplique
  // el intradós del forjado. En el GLB se conservan como objetos separados.
  const losas = exportar ? [] : datos.equipamiento.filter(q=>q.tipo==='losa').map(q=>({...q,poligono:planta(q)}));
  const juntas = remates(piso), solidos = [...piso.solidos,...juntas];
  const muros = [...datos.muros,...juntas].map(planta), huecos = datos.huecos.map(h => ({ ...h, poligono:planta(h) }));
  const falsos = falsosTechos.map((f,i) => ({ ...f, techo:true, id:'techo-'+f.espacio+'-'+i }));
  const z = niveles([-F,0,H,...(exportar ? [] : [H+F,...datos.espacios.filter(e=>e.exterior && e.techo.z).map(e=>e.techo.z)]), ...[...solidos,...falsos,...losas].flatMap(s => s.z)]);
  // Donde se ha quitado un tabique entero, lo que queda encima es el escalón entre dos techos: se va con ellos.
  const abiertos = huecos.filter(h => h.junta), escalon = s => abiertos.some(h => s.muro===h.muro && s.z[0]>=h.z[1]-.001);
  const macizos = solidos.map(s => ['fachada','medianera'].includes(s.tipo) && !exportar ? {...s,retirar:s.muro} : escalon(s) ? {...s,techo:true,escalon:true} : s);
  const cubierta = { techo:true }, panel = paneles(o);
  const columnas = celdas([...muros,...[...datos.espacios,...solidos,...falsos,...huecos,...losas].map(s => s.poligono)], (x,y) => {
    const muro = muros.some(p => dentro(p,x,y));
    let e = datos.espacios.find(e => dentro(e.poligono,x,y));
    const losa = losas.find(q=>dentro(q.poligono,x,y));
    // Las coordenadas de dos caras contiguas pueden redondearse a
    // milímetros distintos. Cerrar solo la rendija entre ambas.
    let encuentro;
    if (!e && !muro && !losa) {
      const cerca = p => junto(p,x,y,.001);
      const vecinas = muros.filter(cerca);
      if (!vecinas.length) return;
      e = datos.espacios.find(e=>cerca(e.poligono));
      if (!e && vecinas.length<2) return;
      if (!e) encuentro = macizos.filter(s=>cerca(s.poligono));
    }
    const hueco = !e && huecos.find(h=>dentro(h.poligono,x,y));
    const salida = hueco && ['balconera','ventana'].includes(hueco.tipo);
    const suelo = { suelo:true, e:e ?? espacioEn(x,y), umbral:salida && (piso.espacio.get(hueco.une[1])?.suelo ?? 'canto') };
    const piezas = encuentro ?? [...macizos,...falsos].filter(s => dentro(s.poligono,x,y));
    return z.slice(1).map((b,i) => {
      const h = (z[i]+b)/2;
      if (losa && h>losa.z[0] && h<losa.z[1]) return losa;
      if (!muro && !e && losa) return;
      if (h<0) return suelo;
      if (encuentro && h<=H && piezas.filter(s=>h>s.z[0] && h<s.z[1]).length<2) return;
      if (!exportar && (muro || !e?.exterior ? h>H : e.techo.z && h>e.techo.z)) return cubierta;
      return piezas.find(s => h>s.z[0] && h<s.z[1]);
    });
  });
  // La carta de un suelo sigue el lado más largo de su estancia: así las giradas no gastan esquinas.
  const largos = new Map(datos.espacios.map(({id,poligono}) => [id,direccionLarga(poligono)]));
  frontera(columnas,z,(s,corte,q,n,mostrar) => {
    if (exportar && corte) return;
    let [x,y] = n.map((v,k) => q.reduce((a,p) => a+p[k],0)/q.length + v*.0001), e = s.suelo && n[2]>0 ? s.e : espacioEn(x,y);
    if (!e) { // entre una cara inclinada y su estancia, o su hueco, puede quedar una rendija de redondeo: sigue siendo de la estancia, no de la calle
      if (n[2]) e = datos.espacios.find(e => junto(e.poligono,x,y,.0015)) ?? null;
      else { x += n[0]*.01; y += n[1]*.01; e = espacioEn(x,y); }
    }
    const espacio = e?.id ?? 'fuera', capa = mostrar ? 'recorte' : corte ? 'corte' : s.techo ? 'techo' : 'fijo';
    let sup;
    if (corte) sup = mostrar || n[2]>0 ? 'corte' : 'blanco';
    else if (s.tipo==='losa') sup = s.acabado ?? 'canto';
    else if (s.suelo) sup = n[2]>0 ? s.umbral || e?.suelo || 'canto' : 'canto';
    else if (s.techo) sup = n[2]<0 ? 'techo' : s.escalon ? 'blanco' : 'canto';
    else if (n[2]) sup = n[2]<0 ? 'techo' : 'blanco';
    else sup = !e || e.exterior ? 'fachada' : dentro(e.poligono,x,y) ? paredDe(e,n) : 'blanco';
    o.en({ id:exportar ? s.muro ?? s.id ?? s.e?.id ?? sup : sup, espacio, capa, retirar:s.retirar, mostrar });
    if (s.tipo==='losa' && !corte) o.con('liso',ac[sup]?.color ?? '#d9d5cd',.9);
    else acabado(o,sup,ac,corte ? .75 : 0);
    const uv = n[2] ? p => {
      const [a,b] = e?.giro ? aLocal(e,p) : p;
      return ac[sup]?.sentido === 'x' ? [b,a] : [a,b];
    } : ([a,b,c]) => [b*n[0]-a*n[1],c];
    // La azotea y la cara de abajo del forjado no se ven nunca: solo tapan la luz.
    const oculta = n[2] && (q[0][2]<=-F || q[0][2]>=H+F);
    panel.agregar(q,n,uv,oculta ? .03 : espacio==='fuera' ? .15 : 1,n[2] && e ? largos.get(e.id) : undefined);
  },!exportar);
  o.en({ retirar:undefined, mostrar:undefined });
  panel.cartas();
  if (!exportar) zocalos(o,piso);
}

// Se recorta la unión de las bandas de rodapié contra las estancias y los
// obstáculos. Así el inglete queda cerrado también en una esquina oblicua.
function zocalos(o,piso) {
  const {datos} = piso, g = .012, {valor:alto, acabado:sup} = datos.alturas.zocalo;
  const salas = datos.espacios.filter(e => (datos.acabados[e.suelo]?.textura ?? e.suelo)==='roble' && !e.parteDe);
  if (!salas.length || !alto) return;
  const paredes = piso.solidos.filter(s => s.z[0]<alto && s.z[1]>0).map(s => s.poligono);
  const bandas = paredes.flatMap(pol => pol.map(([x,y],i) => {
    const [u,v] = pol[(i+1)%pol.length], l = Math.hypot(u-x,v-y), a = g*(u-x)/l, b = g*(v-y)/l;
    return [[x-a+b,y-b-a],[u+a+b,v+b-a],[u+a-b,v+b+a],[x-a-b,y-b+a]];
  }));
  const estorbos = datos.equipamiento.filter(q => q.z[0]<alto || ['muebleBajo','horno'].includes(q.tipo)).map(planta);
  // Un paso sin puerta ni tapetas: el rodapié sigue por sus jambas.
  const pasos = datos.huecos.filter(h => h.tipo==='paso' && !h.tapeta && h.z[0]<alto);
  for (const h of pasos) salas.push({ id:h.une[0], poligono:planta(h) });
  for (const h of datos.huecos) if (h.z[0]<alto && !pasos.includes(h)) {
    const [x,y,u,v] = h.caja, t = h.tapeta ?? 0, a = u-x>v-y ? t : .05, b = u-x>v-y ? .05 : t;
    estorbos.push(planta({ caja:[x-a,y-b,u+a,v+b], giro:h.giro }));
  }
  const c = celdas([...salas.map(e=>e.poligono),...bandas,...paredes,...estorbos],(x,y) => {
    const en = p => dentro(p,x,y);
    const sala = salas.find(e => en(e.poligono));
    if (sala && bandas.some(en) && !paredes.some(en) && !estorbos.some(en)) return [sala];
  });
  const panel = paneles(o);
  frontera(c,[0,alto],(e,_,q,n) => {
    if (n[2]<0) return;
    if (!n[2] && paredes.some(p => dentro(p,...[0,1].map(k => (q[0][k]+q[1][k])/2+n[k]*1e-5)))) return;
    // La tira de arriba sigue su tramo de pared: ahí van la veta de la madera y la carta de luz.
    const t = n[2] ? direccionLarga(q) : [-n[1],n[0]];
    o.en({ id:'zocalo', espacio:e.id, capa:'fijo' });
    if (sup) acabado(o,sup,datos.acabados); else o.con('liso', datos.acabados.lacadoBlanco?.color ?? '#f4f4f2', .45);
    panel.agregar(q,n,([x,y,z])=>[n[2] ? y*t[0]-x*t[1] : z, x*t[0]+y*t[1]],1,n[2] ? t : undefined);
  });
  panel.cartas();
}
