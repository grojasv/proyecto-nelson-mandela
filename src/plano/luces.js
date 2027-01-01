// Intersección de una recta con caras finitas. La distancia tiene signo.
import { planta, dentroPoligono } from '../nucleo/piso.js';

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
export function escuadrar(desde, punto, caras, margen, cara) {
  const ejes = [[1, 0], [0, 1]];
  for (const { a, b } of caras) {
    const [x, y] = resta(b, a), l = Math.hypot(x, y);
    if (Math.min(Math.abs(x), Math.abs(y)) < 1e-7) continue;
    const u = [x / l, y / l], v = [-u[1], u[0]];
    const d = corte(desde, v, a, b);
    if (d != null && Math.abs(d) < 0.005) ejes.push(u, v);
  }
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

export function luzEntreCaras(poligonos, p, eje) {
  const candidatos = [];
  for (const pol of poligonos) pol.forEach((a, i) => {
    const b = pol[(i + 1) % pol.length], [x, y] = resta(b, a), l = Math.hypot(x, y);
    if (l < 1e-6) return;
    const n = [y / l, -x / l];
    if (Math.abs(n[eje]) + 1e-9 < Math.SQRT1_2) return;
    const dir = n[eje] < 0 ? [-n[0], -n[1]] : n;
    const d = corte(p, dir, a, b);
    if (d !== null) candidatos.push({ dir, d });
  });
  // La normal de la cara más cercana fija la dirección en estancias trapezoidales.
  candidatos.sort((a, b) => Math.abs(a.d) - Math.abs(b.d));
  for (const { dir, d } of candidatos) {
    let izq = -Infinity, der = Infinity;
    for (const pol of poligonos) pol.forEach((a, i) => {
      const t = corte(p, dir, a, pol[(i + 1) % pol.length]);
      if (t == null || Math.abs(t) < 1e-7) return;
      if (t < 0) izq = Math.max(izq, t);
      else der = Math.min(der, t);
    });
    if (Math.abs(d) < 1e-7) {
      if (poligonos.some(pol => dentroPoligono(pol, ...avanzar(p, dir, -0.0001)))) izq = 0;
      else der = 0;
    }
    if (!Number.isFinite(der - izq) || d < izq - 1e-6 || d > der + 1e-6) continue;
    return [avanzar(p, dir, izq), avanzar(p, dir, der)];
  }
  return null;
}

export function medirLuz(piso, p, eje, paso = false, muebles = true) {
  const z = Math.abs(p[2]) < 0.001 ? 0 : p[2];
  const cierres = piso.datos.huecos.filter(h => ['ventana', 'balconera'].includes(h.tipo));
  const poligonos = paso ? piso.obstaculos({ muebles }).map(o => o.poligono)
    : [...piso.solidos, ...cierres].filter(o => z >= o.z[0] && z <= o.z[1]).map(planta);
  if (paso && poligonos.some(pol => dentroPoligono(pol, ...p))) return null;
  return luzEntreCaras(poligonos, p, eje)?.map(q => [...q, z]) ?? null;
}
