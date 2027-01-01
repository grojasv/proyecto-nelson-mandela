// Cotas paralelas a las caras largas. Cada fila ocupa una banda fuera de la planta.
import { planta, aLocal, aPlano } from '../nucleo/piso.js';

const dot = ([x, y], [u, v]) => x * u + y * v;
const maximo = (pol, e) => Math.max(...pol.map(p => dot(p, e)));
const minimo = (pol, e) => Math.min(...pol.map(p => dot(p, e)));

export const aEscuadra = piso => piso.datos.muros.every(m => m.caja && !m.giro);

/** `papel`: cuánto ocupa un texto en metros respecto a la escala 1:50. */
export function cadenas(piso, totales = false, papel = 1) {
  if (aEscuadra(piso)) return [];
  const { muros, huecos, espacios, equipamiento } = piso.datos;
  const piezas = [...muros, ...espacios.filter(e => e.exterior), ...equipamiento, ...huecos].map(planta);
  const plantaCompleta = piezas.flat();
  const ancho = 0.27 * papel; // medio rótulo
  const bandas = [], cotas = [];
  function fila(u, n, cortes) {
    const angulo = Math.atan2(u[1], u[0]) * 180 / Math.PI;
    const punto = (t, d) => [t * u[0] + d * n[0], t * u[1] + d * n[1]];
    const tramos = [];
    let hasta = -Infinity;
    for (let i = 1; i < cortes.length; i++) {
      const a = cortes[i - 1], b = cortes[i];
      if (b - a < 0.001) continue;
      const centro = Math.max((a + b) / 2, hasta + ancho);
      hasta = centro + ancho;
      tramos.push({ a, b, centro });
    }
    // Se pega a lo que mide: solo la aparta lo que tiene delante.
    const a = Math.min(cortes[0], tramos[0].centro - ancho), b = Math.max(cortes.at(-1), hasta);
    const delante = (lista, aire) => lista.filter(q => maximo(q, u) > a - aire && minimo(q, u) < b + aire);
    let d = Math.max(...delante(piezas, -0.01).map(q => maximo(q, n))) + 0.27 * papel;
    for (const q of delante(bandas, 0.12 * papel).sort((p, q) => minimo(p, n) - minimo(q, n)))
      if (minimo(q, n) < d + 0.37 * papel && maximo(q, n) > d - 0.15 * papel) d = maximo(q, n) + 0.17 * papel;
    bandas.push([punto(a, d - 0.10 * papel), punto(b, d - 0.10 * papel), punto(b, d + 0.32 * papel), punto(a, d + 0.32 * papel)]);
    for (const { a, b, centro } of tramos) {
      cotas.push({ p0: punto(a, d), p1: punto(b, d), textoPos: punto(centro, d + 0.18 * papel),
        metros: b - a, angulo, eje: Math.abs(u[0]) > Math.abs(u[1]) ? 'x' : 'y' });
    }
  }
  for (const m of muros) {
    if (m.tipo === 'pilar' || m.tipo === 'macizo') continue;
    const pol = planta(m), local = pol.map(p => aLocal(m, p));
    const largo = k => Math.max(...local.map(p => p[k])) - Math.min(...local.map(p => p[k]));
    const k = largo(0) >= largo(1) ? 0 : 1;
    const ventanas = huecos.filter(h => h.muro === m.id);
    if (!ventanas.length && (!m.giro || largo(k) < 2)) continue;
    if (!m.giro && !['fachada', 'medianera'].includes(m.tipo)) continue;
    const origen = aPlano(m, [0, 0]);
    const u = aPlano(m, k ? [0, 1] : [1, 0]).map((v, i) => v - origen[i]);
    if (u[0] < -1e-8 || (Math.abs(u[0]) < 1e-8 && u[1] > 0)) { u[0] *= -1; u[1] *= -1; }
    let n = [-u[1], u[0]];
    if (maximo(plantaCompleta, n) - maximo(pol, n) > minimo(pol, n) - minimo(plantaCompleta, n)) n = [-n[0], -n[1]];
    const cara = pol.filter(p => Math.abs(dot(p, n) - maximo(pol, n)) < 0.001);
    const borde = cara.length >= 2 ? cara : pol;
    const cortes = [minimo(borde, u), maximo(borde, u)];
    for (const h of ventanas) cortes.push(minimo(planta(h), u), maximo(planta(h), u));
    fila(u, n, cortes.sort((a, b) => a - b));
  }
  if (totales) for (const [u, n] of [[[1, 0], [0, -1]], [[0, -1], [-1, 0]]])
    fila(u, n, [minimo(plantaCompleta, u), maximo(plantaCompleta, u)]);
  return cotas;
}

export function remates(c, papel = 1) {
  if (c.angulo == null) return [c.p0, c.p1].map(([u, v]) => [[u - 0.055, v + 0.055], [u + 0.055, v - 0.055]]);
  const a = (c.angulo - 45) * Math.PI / 180;
  const x = 0.072 * papel * Math.cos(a), y = 0.072 * papel * Math.sin(a);
  return [c.p0, c.p1].map(([u, v]) => [[u - x, v - y], [u + x, v + y]]);
}
