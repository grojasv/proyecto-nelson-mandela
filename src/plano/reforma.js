// Lo propio de la versión reformada en el plano: qué se quita, qué se pone y las estancias que se unen. Sin DOM.
import { geometriaHueco } from './geometria.js';

/** Estos trazos ya van en metros del piso: se dibujan como los de un objeto sin girar. */
export const EN_EJES = { caja: [0, 0, 0, 0] };
const rect = ([x0, y0, x1, y1], estilo) => ({ tipo: 'rect', x: x0, y: y0, w: x1 - x0, h: y1 - y0, rx: 0, estilo });

/** Trazos compartidos por pantalla, PDF y DXF. Sin reforma, ninguno. */
export function trazosReforma(piso, { muebles = true } = {}) {
  const r = piso.datos.reforma;
  if (!r) return [];
  const t = [], es = (o) => r.nuevo.has(o.id);
  for (const h of piso.datos.huecos) if (es(h)) t.push(rect(h.caja, 'reformaQuita')); // el trozo de tabique que se va
  for (const h of r.quitado) {
    t.push(rect(h.caja, 'reformaMuro')); // el hueco que se cierra
    for (const { bisagra: [x1, y1], abierto: [x2, y2], tipo } of geometriaHueco(piso, h).hojas)
      if (tipo === 'abatible') t.push({ tipo: 'linea', x1, y1, x2, y2, estilo: 'reformaQuita' });
  }
  for (const q of piso.datos.equipamiento) if (es(q) && q.tipo === 'encimera') t.push(rect(q.caja, 'reformaPone'));
  if (muebles) for (const m of piso.datos.muebles) if (es(m) && m.tipo !== 'taburete') t.push({ ...rect(m.caja, 'reformaPone'), mueble: true });
  return t;
}

/** Contorno de dos estancias unidas por un hueco recto: el de la primera, salta por el hueco, el de la segunda y vuelve. */
function unir(a, b, { caja: [x0, y0, x1, y1] }) {
  const k = x1 - x0 > y1 - y0 ? 0 : 1, c = [[x0, y0], [x1, y1]], lim = [c[0][k], c[1][k]];
  const rodear = (pol) => { // desde un extremo del hueco hasta el otro, por fuera de él
    for (let i = 0; i < pol.length; i++) {
      const p = pol[i], q = pol[(i + 1) % pol.length], n = 1 - k;
      if (Math.abs(p[n] - q[n]) > 1e-6 || Math.min(Math.abs(p[n] - c[0][n]), Math.abs(p[n] - c[1][n])) > 1e-3) continue;
      const [l, h] = [Math.min(p[k], q[k]), Math.max(p[k], q[k])];
      if (l > lim[0] + 1e-3 || h < lim[1] - 1e-3) continue;
      const en = (v) => (k ? [p[0], v] : [v, p[1]]), sube = q[k] > p[k];
      return [en(lim[sube ? 1 : 0]), ...pol.slice(i + 1), ...pol.slice(0, i + 1), en(lim[sube ? 0 : 1])];
    }
    return null;
  };
  const u = rodear(a), v = rodear(b);
  if (!u || !v) return null;
  if (Math.abs(u.at(-1)[k] - v[0][k]) > 1e-6) v.reverse();
  return [...u, ...v].filter((p, i, l) => Math.hypot(p[0] - l.at(i - 1)[0], p[1] - l.at(i - 1)[1]) > 1e-6);
}

/** Uniones con su contorno común: la cota de ancho va de pared a pared, no a un tabique que ya no está. */
export const contornosUnidos = (piso) => piso.uniones.map((u) => ({ ...u, poligono: unir(...u.espacios.map((id) => piso.espacio.get(id).poligono), u.hueco) })).filter((u) => u.poligono);

/** «Reforma: cocina abierta · mesa en isla». Vacío si no es una reforma. */
export function nombreReforma({ datos: { reforma: r } }, conPosicion = true) {
  if (!r) return '';
  return `Reforma: ${r.nombre.toLowerCase()}` + (conPosicion && r.posicion ? ` · ${(r.posicionesDe ?? 'muebles').toLowerCase()} en ${r.posicion.nombre.toLowerCase()}` : '');
}
