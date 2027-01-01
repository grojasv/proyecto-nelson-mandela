// Intersección de una recta con caras finitas. La distancia tiene signo.
import { planta, dentroPoligono, alBorde } from '../nucleo/piso.js';

const cruz = ([x, y], [u, v]) => x * v - y * u;
const resta = ([x, y], [u, v]) => [x - u, y - v];
const avanzar = ([x, y], [u, v], t) => [x + t * u, y + t * v];

function corte(p, dir, a, b) {
  const lado = resta(b, a), det = cruz(dir, lado);
  if (Math.abs(det) < 1e-9) return null;
  const delta = resta(a, p), t = cruz(delta, dir) / det;
  return t >= -1e-8 && t <= 1 + 1e-8 ? cruz(delta, lado) / det : null;
}

// También al tocar una esquina hay más de una dirección válida.
function direcciones(desde, caras) {
  const ejes = [[1, 0], [0, 1]];
  for (const { a, b } of caras) {
    const [x, y] = resta(b, a), l = Math.hypot(x, y);
    if (Math.min(Math.abs(x), Math.abs(y)) < 1e-7) continue;
    const u = [x / l, y / l], v = [-u[1], u[0]];
    const d = corte(desde, v, a, b);
    if (d != null && Math.abs(d) < 0.005) ejes.push(u, v);
  }
  return ejes;
}

export function escuadrar(desde, punto, caras, margen, cara) {
  const ejes = direcciones(desde, caras);
  let mejor = punto;
  for (const dir of ejes) {
    const delta = resta(punto, desde);
    const t = cara ? corte(desde, dir, cara.a, cara.b) : delta[0] * dir[0] + delta[1] * dir[1];
    if (t == null || Math.abs(t) < 0.15) continue;
    const q = avanzar(desde, dir, t), d = Math.hypot(...resta(q, punto));
    if (d < margen) { margen = d; mejor = q; }
  }
  return mejor;
}

// Al medir una jamba, la esquina del otro extremo ha de quedar en la misma cara.
export function esquinaAlineada(desde, elegida, caras, imanes, toque, radio) {
  const delta = resta(elegida.p, desde);
  const ejes = direcciones(desde, caras).sort((a, b) => Math.abs(cruz(delta, a)) - Math.abs(cruz(delta, b)));
  for (const dir of ejes) {
    const desviacion = Math.abs(cruz(delta, dir));
    if (desviacion <= 0.005) return elegida;
    if (desviacion > 0.30 || Math.hypot(...delta) < 0.4) continue;
    const recta = imanes.find(q => Math.abs(cruz(resta(q.p, desde), dir)) <= 0.005
      && Math.abs(cruz(resta(q.p, elegida.p), [-dir[1], dir[0]])) <= 0.005);
    if (recta && Math.hypot(...resta(recta.p, toque)) < radio) return recta;
  }
  return elegida;
}

// Lo primero que se encuentra a cada lado de `p`, con la normal de su cara.
function choques(poligonos, p, dir) {
  let izq = { t: -Infinity }, der = { t: Infinity };
  const dentro = s => poligonos.some(pol => dentroPoligono(pol, ...avanzar(p, dir, s * 0.0001)));
  for (const pol of poligonos) pol.forEach((a, i) => {
    const b = pol[(i + 1) % pol.length], t = corte(p, dir, a, b);
    if (t == null) return;
    const [x, y] = resta(b, a), l = Math.hypot(x, y), cara = { t, n: [y / l, -x / l] };
    const apoyado = Math.abs(t) < 1e-7;
    if (apoyado ? dentro(-1) : t < 0) { if (t > izq.t) izq = cara; }
    else if (!apoyado || dentro(1)) { if (t < der.t) der = cara; }
  });
  return [izq, der];
}

/**
 * Distancia libre entre las dos caras que rodean a `p`. Siempre sale perpendicular a una de ellas:
 * si alguna sigue los ejes manda esa, y solo entre dos inclinadas se inclina la medida.
 */
export function luzEntreCaras(poligonos, p, eje) {
  const inclinadas = [];
  for (const pol of poligonos) pol.forEach((a, i) => {
    const b = pol[(i + 1) % pol.length], [x, y] = resta(b, a), l = Math.hypot(x, y);
    if (l < 1e-6) return;
    const n = (eje ? -x : y) < 0 ? [-y / l, x / l] : [y / l, -x / l];
    if (n[eje] < Math.SQRT1_2 - 1e-9) return;
    const d = corte(p, n, a, b);
    if (d !== null) inclinadas.push({ n, d: Math.abs(d) });
  });
  inclinadas.sort((a, b) => a.d - b.d);
  for (const dir of [eje ? [0, 1] : [1, 0], ...inclinadas.map(c => c.n)]) {
    const [izq, der] = choques(poligonos, p, dir);
    if (!Number.isFinite(der.t - izq.t)) continue;
    if ([izq, der].some(({ n }) => Math.abs(cruz(n, dir)) < 1e-6)) return [avanzar(p, dir, izq.t), avanzar(p, dir, der.t)];
  }
  return null;
}

// Dos polígonos convexos se tocan como mucho en el borde.
function separados(p, q) {
  return [p, q].some(pol => pol.some((a, i) => {
    const [x, y] = resta(pol[(i + 1) % pol.length], a), l = Math.hypot(x, y);
    const [m, n] = [p, q].map(k => k.map(([u, v]) => (v * x - u * y) / l));
    return Math.max(...m) <= Math.min(...n) + 0.001 || Math.max(...n) <= Math.min(...m) + 0.001;
  }));
}

/**
 * Paso libre: lo que recorre una persona sin rozar nada, no una línea que se cuela por una rendija.
 * Si junto al punto no hay sitio a los dos lados, se aparta lo justo. null si no cabe.
 */
const MEDIO_CUERPO = 0.25, APARTARSE = 0.3;
function pasoLibre(poligonos, p, eje) {
  for (let i = 0; i <= APARTARSE * 200; i++) {
    const q = [...p.slice(0, 2)];
    q[1 - eje] += (i % 2 ? 1 : -1) * Math.ceil(i / 2) / 100;
    if (poligonos.some(pol => dentroPoligono(pol, ...q))) continue;
    const luz = luzEntreCaras(poligonos, q, eje);
    if (!luz) continue;
    const [a, b] = luz, largo = Math.hypot(...resta(b, a));
    if (largo < 0.01) continue;
    const d = resta(b, a).map(v => v / largo), n = [-d[1], d[0]];
    const fin = Math.min(0.05, largo / 4); // una pared algo inclinada no cierra el paso
    const franja = [[fin, -1], [largo - fin, -1], [largo - fin, 1], [fin, 1]]
      .map(([t, lado]) => avanzar(avanzar(a, d, t), n, lado * MEDIO_CUERPO));
    if (poligonos.every(pol => separados(franja, pol))) return luz;
  }
  return null;
}

/** ¿El punto está en la vivienda, muros incluidos? */
export const enVivienda = (piso, [x, y]) => [...piso.datos.espacios, ...piso.datos.muros, ...piso.datos.huecos]
  .some(o => { const pol = planta(o); return dentroPoligono(pol, x, y) || alBorde(pol, x, y).d < 0.05; });

export function medirLuz(piso, p, eje, paso = false, muebles = true) {
  if (paso) {
    const poligonos = piso.obstaculos({ muebles, altura: 1.9 }).map(o => o.poligono);
    if (poligonos.some(pol => dentroPoligono(pol, ...p))) return null;
    return pasoLibre(poligonos, p, eje)?.map(q => [...q, 0]) ?? null;
  }
  const z = Math.abs(p[2]) < 0.001 ? 0 : p[2];
  const cierres = piso.datos.huecos.filter(h => ['ventana', 'balconera'].includes(h.tipo));
  const barandillas = piso.datos.equipamiento.filter(q => q.tipo === 'barandilla');
  const poligonos = [...piso.solidos, ...cierres, ...barandillas].filter(o => z >= o.z[0] && z <= o.z[1]).map(planta);
  return luzEntreCaras(poligonos, p, eje)?.map(q => [...q, z]) ?? null;
}
