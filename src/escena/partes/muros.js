// Muros, suelos, techos y zócalos: la superficie vista de la unión de todas las cajas del piso.
// Las caras que se tocan desaparecen y las que siguen en el mismo plano se juntan, así no hay costuras ni caras dobles.
import { dentroPoligono, dentroCaja } from '../../nucleo/piso.js';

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

/** Acabado de una pared justo delante de un punto: el de su estancia o, tras el falso techo y en los huecos, pintura. */
export const clasePared = (piso, [x, y, z]) => { const e = piso.datos.espacios.find((k) => k.paredes === 'azulejo' && z < k.techo.z && dentroPoligono(k.poligono, x, y)); return e ? 'azulejo' : 'blanco'; };

/** Dibuja una cara de carasVistas con el acabado `sup`. */
export function pintarCara(o, c, sup, ac, { luz = 0, dens = 1 } = {}) {
  if (ac[sup] && ['azulejo', 'gres', 'roble'].includes(sup)) o.con(sup, '#ffffff', { azulejo: 0.32, gres: 0.5, roble: 0.62 }[sup]);
  else o.con('liso', { fachada: '#e6e3dc', canto: '#d9d5cd', corte: '#aaa59d' }[sup] ?? ac.blanco.color, 0.92);
  if (luz) o.ac.emite = luz;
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


export function ponerMuros(o, piso) {
  const { datos } = piso, ac = datos.acabados, V = volumenes(piso), todo = [...V.muros, ...V.falsos, ...V.suelo, ...V.cubierta];
  const dentro = datos.espacios.filter((e) => !e.exterior);
  const cortes = [0, 1].map((k) => dentro.flatMap((e) => e.poligono.map((p) => p[k]))); cortes.push([]);
  const sala = (x, y) => dentro.find((e) => dentroPoligono(e.poligono, x, y));
  const huecoEn = (x, y, z) => datos.huecos.find((h) => dentroCaja(h.caja, x, y) && z > h.z[0] && z < h.z[1]);
  const donde = ([x, y, z]) => {
    const e = sala(x, y); if (e) return { e: e.id, sup: e.paredes };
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
    const d = donde([x, y, z]);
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
