// Lo que solo aparece en una reforma: tira de luz bajo los muebles altos y junta entre dos suelos.
import { ALU } from './piezas.js';

/** Perfil de aluminio con difusor. Si dice en qué `enchufe` va, baja por la pared un cable hasta él. */
export function tiraLed(o, q, { piso, W, D, H }) {
  const e = 0.0025, toma = piso.datos.instalaciones.find((p) => p.id === q.enchufe);
  o.con(...ALU); o.caja([0, 0, e], [W, D, H], { sin: ['-c', '+c'] });
  for (const [a0, a1] of [[0, e], [W - e, W]]) o.caja([a0, 0, 0], [a1, D, e], { sin: ['+c'] });
  o.con('liso', '#fff6e6', 0.5, 0, 3.2); o.caja([e, 0.001, 0], [W - e, D - 0.001, e], { sin: ['+c'] });
  if (!toma) return;
  const a = toma.x - q.caja[0], b = toma.y - q.caja[1] + 0.006, c = toma.z - q.z[0];
  o.con('liso', '#eeeeec', 0.5); o.tubo([[a, 0, H - 0.004], [a, b, H - 0.004], [a, b, c + 0.05]], 0.003, 6);
  o.redonda([a - 0.022, b - 0.002, c - 0.03], [a + 0.022, b + 0.03, c + 0.05], 0.006, { seg: 2, paso: 9 });
}

/** Perfil a ras de suelo donde se juntan los dos solados de un paso abierto (`junta: true`). */
export function juntaDeSuelos(o, piso, h) {
  const [x0, y0, x1, y1] = h.caja, enX = x1 - x0 > y1 - y0, k = enX ? 1 : 0, [mia, otra] = h.une.map((id) => piso.espacio.get(id));
  if (!otra || mia.suelo === otra.suelo) return;
  // El hueco lleva el suelo de su primer espacio: la junta va en el borde del segundo.
  const centro = (e) => e.poligono.reduce((s, p) => s + p[k] / e.poligono.length, 0), b = centro(otra) > centro(mia) ? h.caja[k + 2] : h.caja[k], m = 0.009;
  o.en({ id: h.id, espacio: otra.id, capa: 'fijo' }).con('liso', '#b4b6b6', 0.4, 1);
  o.redonda(enX ? [x0, b - m, 0] : [b - m, y0, 0], enX ? [x1, b + m, 0.002] : [b + m, y1, 0.002], 0.0008, { seg: 1, paso: 9 });
}
