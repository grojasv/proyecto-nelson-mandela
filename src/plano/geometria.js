// Geometría arquitectónica 2D derivada de src/nucleo/piso.js (sin DOM, sin medidas fijas).
// Usada por el plano interactivo SVG, la miniatura de portada, el DXF y el PDF a escala 1:50.
import { cadenas } from './cadenas.js';
import { escuadrar, esquinaAlineada, luzEntreCaras } from './luces.js';
import { aLocal, aPlano, planta, alBorde, dentroPoligono, num } from '../nucleo/piso.js';

export const Z_CORTE_PLANTA = 1.2;

/** Calcula la caja envolvente [minX, minY, maxX, maxY] de todo el piso. */
export function cajaPiso(piso, { incluirMuebles = false, acotar = false } = {}) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const mete = (x, y) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };
  const { espacios, muros, huecos, equipamiento, muebles } = piso.datos;
  for (const o of [...espacios, ...muros, ...huecos, ...equipamiento, ...(incluirMuebles ? muebles : [])])
    for (const [x, y] of planta(o)) mete(x, y);
  if (acotar) for (const c of cadenas(piso, acotar === 'total')) {
    mete(...c.p0); mete(...c.p1);
    const [x, y] = c.textoPos;
    mete(x - 0.30, y - 0.30); mete(x + 0.30, y + 0.30);
  }
  return [minX, minY, maxX, maxY];
}

/** Sólidos de muro cortados por el plano horizontal z = Z_CORTE_PLANTA. */
export function solidosEnCorte(piso, zCorte = Z_CORTE_PLANTA) {
  return piso.solidos.filter((s) => s.z[0] < zCorte && s.z[1] > zCorte);
}

/** Caja envolvente de un polígono. */
export function cajaPoligono(pol) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pol) {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}

/**
 * Polo de inaccessibilidad aproximado: punto interior más alejado de las paredes.
 * Ideal para colocar etiquetas en estancias rectangulares o en L.
 */
export function centroVisualEspacio(espacio) {
  const pol = espacio.poligono;
  const [x0, y0, x1, y1] = cajaPoligono(pol);
  const w = x1 - x0, h = y1 - y0;
  let mejorX = (x0 + x1) / 2, mejorY = (y0 + y1) / 2, mejorD = -1;
  const pasos = 18;
  for (let i = 1; i < pasos; i++) {
    for (let j = 1; j < pasos; j++) {
      const x = x0 + (w * i) / pasos;
      const y = y0 + (h * j) / pasos;
      if (!dentroPoligono(pol, x, y)) continue;
      const d = alBorde(pol, x, y).d;
      if (d > mejorD) { mejorD = d; mejorX = x; mejorY = y; }
    }
  }
  // Refinamiento local alrededor del mejor punto
  let paso = Math.max(w, h) / pasos;
  for (let it = 0; it < 4; it++) {
    paso *= 0.5;
    for (const dx of [-paso, 0, paso]) {
      for (const dy of [-paso, 0, paso]) {
        const x = mejorX + dx, y = mejorY + dy;
        if (!dentroPoligono(pol, x, y)) continue;
        const d = alBorde(pol, x, y).d;
        if (d > mejorD) { mejorD = d; mejorX = x; mejorY = y; }
      }
    }
  }
  return { x: mejorX, y: mejorY, radio: Math.max(0, mejorD) };
}

/** Punto transitable dentro de una estancia para el botón «Entrar aquí». */
export function puntoEntradaEspacio(piso, espacio) {
  const obs = piso.obstaculos({ muebles: false });
  const despeje = (x, y) => {
    let minD = Infinity;
    for (const { poligono } of obs) {
      if (dentroPoligono(poligono, x, y)) return 0;
      const d = alBorde(poligono, x, y).d;
      if (d < minD) minD = d;
    }
    return minD;
  };
  // Si hay parada en el recorrido para esta estancia, usarla si está libre
  const paradas = (piso.datos.recorrido ?? []).filter((r) => r.espacio === espacio.id);
  for (const r of paradas) {
    if (dentroPoligono(espacio.poligono, r.en[0], r.en[1]) && despeje(r.en[0], r.en[1]) >= 0.22) {
      return [r.en[0], r.en[1]];
    }
  }
  // Buscar el punto interior con mayor despeje de obstáculos
  const [x0, y0, x1, y1] = cajaPoligono(espacio.poligono);
  let best = null, bestD = -1;
  const n = 14;
  for (let i = 1; i < n; i++) {
    for (let j = 1; j < n; j++) {
      const x = x0 + ((x1 - x0) * i) / n;
      const y = y0 + ((y1 - y0) * j) / n;
      if (!dentroPoligono(espacio.poligono, x, y)) continue;
      const d = despeje(x, y);
      if (d > bestD) { bestD = d; best = [x, y]; }
    }
  }
  if (best) return best;
  const c = centroVisualEspacio(espacio);
  return [c.x, c.y];
}

/**
 * Intervalos interiores de un polígono ortogonal/general a lo largo de una recta horizontal (y = val)
 * o vertical (x = val). Devuelve segmentos [[a, b], ...] ordenados.
 */
function segmentosEnLinea(pol, eje, val) {
  const cortes = [];
  for (let i = 0; i < pol.length; i++) {
    const a = pol[i], b = pol[(i + 1) % pol.length];
    const [u0, v0] = eje === 'x' ? [a[0], a[1]] : [a[1], a[0]];
    const [u1, v1] = eje === 'x' ? [b[0], b[1]] : [b[1], b[0]];
    if ((v0 <= val && v1 > val) || (v1 <= val && v0 > val)) {
      const t = (val - v0) / (v1 - v0);
      cortes.push(u0 + t * (u1 - u0));
    }
  }
  cortes.sort((a, b) => a - b);
  const segs = [];
  for (let i = 0; i + 1 < cortes.length; i += 2) {
    if (cortes[i + 1] - cortes[i] > 0.05) segs.push([cortes[i], cortes[i + 1]]);
  }
  return segs;
}

/**
 * Calcula las cotas interiores principales (ancho horizontal y largo vertical) de una estancia
 * a partir de su polígono real, eligiendo las mayores luces libres y evitando pilares/muescas.
 */
export function cotasInterioresEspacio(espacio, puntoReferencia = null) {
  const pol = espacio.poligono;
  const [x0, y0, x1, y1] = cajaPoligono(pol);
  const centro = centroVisualEspacio(espacio);

  // Recoger coordenadas únicas Y y X para encontrar franjas limpias entre vértices
  const ys = [...new Set(pol.map((p) => p[1]))].sort((a, b) => a - b);
  const xs = [...new Set(pol.map((p) => p[0]))].sort((a, b) => a - b);

  // Mejor segmento horizontal (máxima luz libre; en empate, más alejado del centro visual para no pisar el nombre)
  let mejorH = null;
  for (let i = 0; i + 1 < ys.length; i++) {
    if (ys[i + 1] - ys[i] < 0.08) continue;
    const yMid = (ys[i] + ys[i + 1]) / 2;
    for (const [a, b] of segmentosEnLinea(pol, 'x', yMid)) {
      const len = b - a;
      const franja = ys[i + 1] - ys[i];
      if (!mejorH || len > mejorH.longitud + 1e-3 || (Math.abs(len - mejorH.longitud) <= 1e-3 && franja > mejorH.franja)) {
        mejorH = { a, b, longitud: len, franja, yMin: ys[i], yMax: ys[i + 1] };
      }
    }
  }

  // Mejor segmento vertical (máxima luz libre)
  let mejorV = null;
  for (let i = 0; i + 1 < xs.length; i++) {
    if (xs[i + 1] - xs[i] < 0.08) continue;
    const xMid = (xs[i] + xs[i + 1]) / 2;
    for (const [a, b] of segmentosEnLinea(pol, 'y', xMid)) {
      const len = b - a;
      const franja = xs[i + 1] - xs[i];
      if (!mejorV || len > mejorV.longitud + 1e-3 || (Math.abs(len - mejorV.longitud) <= 1e-3 && franja > mejorV.franja)) {
        mejorV = { a, b, longitud: len, franja, xMin: xs[i], xMax: xs[i + 1] };
      }
    }
  }

  // Posicionar las líneas de cota en el borde interior más despejado respecto al punto de referencia
  const ref = puntoReferencia ?? centro;
  const horizontal = mejorH ? (() => {
    const margen = Math.min(0.24, Math.max(0.14, (mejorH.yMax - mejorH.yMin) * 0.14));
    const yArriba = mejorH.yMin + margen;
    const yAbajo = mejorH.yMax - margen;
    const arribaMasLejos = Math.abs(yArriba - ref.y) >= Math.abs(yAbajo - ref.y);
    const y = arribaMasLejos ? yArriba : yAbajo;
    return { p0: [mejorH.a, y], p1: [mejorH.b, y], metros: mejorH.longitud, eje: 'x', ladoTexto: arribaMasLejos ? 1 : -1 };
  })() : { p0: [x0, centro.y], p1: [x1, centro.y], metros: x1 - x0, eje: 'x', ladoTexto: -1 };

  const vertical = mejorV ? (() => {
    const margen = Math.min(0.24, Math.max(0.14, (mejorV.xMax - mejorV.xMin) * 0.14));
    const xIzq = mejorV.xMin + margen;
    const xDer = mejorV.xMax - margen;
    const izqMasLejos = Math.abs(xIzq - ref.x) >= Math.abs(xDer - ref.x);
    const x = izqMasLejos ? xIzq : xDer;
    return { p0: [x, mejorV.a], p1: [x, mejorV.b], metros: mejorV.longitud, eje: 'y', ladoTexto: izqMasLejos ? 1 : -1 };
  })() : { p0: [centro.x, y0], p1: [centro.x, y1], metros: y1 - y0, eje: 'y', ladoTexto: -1 };

  if (pol.some(([x, y], i) => {
    const [u, v] = pol[(i + 1) % pol.length];
    return Math.abs((x - u) * (y - v)) > 1e-8;
  })) {
    for (const [eje, c] of [horizontal, vertical].entries()) {
      const par = luzEntreCaras([pol], [centro.x, centro.y], eje);
      if (!par) continue;
      [c.p0, c.p1] = par;
      c.metros = Math.hypot(c.p1[0] - c.p0[0], c.p1[1] - c.p0[1]);
    }
  }
  return { horizontal, vertical, ancho: horizontal.metros, largo: vertical.metros };
}

/**
 * Calcula la geometría 2D exacta de un hueco (ventana, balconera, puerta, paso):
 * orientación, jambas, hojas fijas y arcos de apertura abatibles de 90°.
 */
export function geometriaHueco(piso, h) {
  const [x0, y0, x1, y1] = h.caja;
  const dx = x1 - x0, dy = y1 - y0;
  const horizontal = dx >= dy;
  const largo = horizontal ? dx : dy;
  const grosor = horizontal ? dy : dx;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;

  const direccionHaciaEspacio = (idEspacio) => {
    const e = idEspacio ? piso.espacio.get(idEspacio) : null;
    if (!e) return 1;
    const paso = grosor / 2 + 0.18;
    for (const signo of [-1, 1]) {
      const p = horizontal ? [cx, cy + paso * signo] : [cx + paso * signo, cy];
      if (dentroPoligono(e.poligono, ...aPlano(h, p))) return signo;
    }
    const c = centroVisualEspacio(e);
    const [x, y] = aLocal(h, [c.x, c.y]);
    return (horizontal ? y < cy : x < cx) ? -1 : 1;
  };

  const hojas = (h.hojas ?? []).map((hoja) => {
    const pMin = horizontal ? x0 : y0;
    const pMax = horizontal ? x1 : y1;
    let a, b;
    if (hoja.de != null && hoja.a != null) {
      a = hoja.de;
      b = hoja.a;
    } else {
      const ancho = hoja.ancho ?? largo;
      const margen = Math.max(0, (largo - ancho) / 2);
      a = pMin + margen;
      b = pMax - margen;
    }
    const len = Math.max(0.01, b - a);
    if (hoja.tipo === 'fija' || hoja.tipo === 'corredera') {
      const lado = direccionHaciaEspacio(h.une[0]);
      const offset = hoja.tipo === 'fija' ? 0 : lado * (hoja.carril ? -1 : 1) * Math.min(0.04, grosor / 4);
      const punto = u => aPlano(h, horizontal ? [u, cy + offset] : [cx + offset, u]);
      return { ...hoja, a, b, len, offset, p0: punto(a), p1: punto(b) };
    }

    const espacioDestino = hoja.hacia ?? (hoja.haciaDentro ? h.une[0] : (h.une[1] ?? h.une[0]));
    const dir = direccionHaciaEspacio(espacioDestino); // -1 o +1 en el eje perpendicular

    // Bisagra en la cara del hueco que da hacia el espacio donde abre la hoja
    const cara = horizontal ? (dir < 0 ? y0 : y1) : (dir < 0 ? x0 : x1);
    let bisagra, cerrado, abierto, angCerrado, angAbierto;

    if (horizontal) {
      const enOeste = hoja.bisagra === 'oeste';
      const hx = enOeste ? a : b;
      const ox = enOeste ? b : a;
      bisagra = [hx, cara];
      cerrado = [ox, cara];
      abierto = [hx, cara + dir * len];
      angCerrado = enOeste ? 0 : Math.PI;
      angAbierto = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      const enNorte = hoja.bisagra === 'norte';
      const hy = enNorte ? a : b;
      const oy = enNorte ? b : a;
      bisagra = [cara, hy];
      cerrado = [cara, oy];
      abierto = [cara + dir * len, hy];
      angCerrado = enNorte ? Math.PI / 2 : -Math.PI / 2;
      angAbierto = dir > 0 ? 0 : Math.PI;
    }

    // Determinar sentido de barrido (sweep SVG en eje Y hacia abajo) para recorrer el arco corto de 90°
    let delta = angAbierto - angCerrado;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    const sweepSvg = delta > 0 ? 1 : 0;

    return {
      tipo: 'abatible', travesano: hoja.travesano,
      a,
      b,
      len,
      dir,
      bisagra: aPlano(h, bisagra),
      cerrado: aPlano(h, cerrado),
      abierto: aPlano(h, abierto),
      angCerrado: angCerrado + (h.giro ?? 0) * Math.PI / 180,
      angAbierto: angAbierto + (h.giro ?? 0) * Math.PI / 180,
      sweepSvg,
      dibujarArco: h.tipo === 'puerta' || h.tipo === 'balconera',
      apertura: hoja.apertura ?? 90,
    };
  });

  return { hueco: h, horizontal, largo, grosor, cx, cy, hojas };
}

/** Puntos de imán deduplicados en 2D (preferencia z = 0 y mayor fiabilidad) para medir en planta. */
export function puntosIman2D(piso) {
  const orden = { foto: 0, tabla: 1, plano: 2, supuesto: 3 };
  const lista = [];
  for (const q of piso.puntosIman) {
    const [x, y, z] = q.p;
    const existente = lista.find((e) => Math.hypot(e.p[0] - x, e.p[1] - y) < 0.015);
    const prioridad = (Math.abs(z) < 0.02 ? 0 : 10) + (orden[q.fuente] ?? 3);
    if (!existente) {
      lista.push({ p: [x, y, 0], id: q.id, fuente: q.fuente, margen: q.margen, _prio: prioridad });
    } else if (prioridad < existente._prio) {
      existente.p = [x, y, 0];
      existente.id = q.id;
      existente.fuente = q.fuente;
      existente.margen = q.margen;
      existente._prio = prioridad;
    }
  }
  const jambas = piso.datos.huecos.flatMap(planta);
  return lista.map(({ _prio, ...rest }) => ({ ...rest, jamba: jambas.some(([x, y]) => Math.hypot(x - rest.p[0], y - rest.p[1]) < 0.015) }));
}

/**
 * Caras (segmentos 2D de muros cortados, huecos, equipamiento y polígonos de estancias)
 * para imantar puntos intermedios sobre paredes o jambas además de esquinas.
 */
export function carasIman2D(piso) {
  const orden = { foto: 0, tabla: 1, plano: 2, supuesto: 3 };
  const mapa = new Map();
  const meter = (x0, y0, x1, y1, fuente) => {
    if (Math.hypot(x1 - x0, y1 - y0) < 0.01) return;
    const inv = x0 > x1 + 1e-6 || (Math.abs(x0 - x1) <= 1e-6 && y0 > y1);
    const ax = inv ? x1 : x0, ay = inv ? y1 : y0;
    const bx = inv ? x0 : x1, by = inv ? y0 : y1;
    const clave = `${Math.round(ax * 500)},${Math.round(ay * 500)}:${Math.round(bx * 500)},${Math.round(by * 500)}`;
    const prio = orden[fuente] ?? 3;
    const prev = mapa.get(clave);
    if (!prev || prio < prev.prio) {
      mapa.set(clave, { a: [ax, ay], b: [bx, by], fuente, prio });
    }
  };
  for (const o of [...piso.datos.huecos, ...piso.datos.equipamiento, ...solidosEnCorte(piso), ...piso.datos.espacios]) {
    const pol = planta(o), fuente = o.fuente ?? piso.muro.get(o.muro)?.fuente ?? 'plano';
    pol.forEach((p, i) => meter(...p, ...pol[(i + 1) % pol.length], fuente));
  }
  return [...mapa.values()].map(({ prio, ...rest }) => rest);
}

/**
 * Ajusta un punto 2D al imán más cercano: da prioridad a esquinas cercanas y, si no,
 * proyecta sobre la cara de muro, hueco o equipamiento más próxima.
 * Con `desde` (el primer punto de la medida), si la esquina elegida queda torcida solo por el
 * grueso de un muro, prefiere otra esquina al alcance que quede a escuadra: 1,32 m y no la diagonal, 1,35.
 */
export function ajustarPuntoAIman2D(mundoX, mundoY, imanes, caras = [], {
  radioEsquina = 0.25,
  radioCara = 0.18,
  desde = null,
} = {}) {
  // Casi a la misma distancia gana la jamba de un hueco: lo que se mide es la puerta, no el pilar de al lado.
  let mejorEsq = null, dEsq = radioEsquina, valor = Infinity;
  for (const q of imanes) {
    const d = Math.hypot(q.p[0] - mundoX, q.p[1] - mundoY), v = q.jamba ? d - radioEsquina * 0.1 : d;
    if (d < radioEsquina && v < valor) { valor = v; dEsq = d; mejorEsq = q; }
  }
  if (desde && mejorEsq) mejorEsq = esquinaAlineada(desde, mejorEsq, caras, imanes, [mundoX, mundoY], radioEsquina);

  let mejorCara = null, dCara = radioCara;
  for (const c of caras) {
    const [ax, ay] = c.a, [bx, by] = c.b;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-10) continue;
    const t = Math.max(0, Math.min(1, ((mundoX - ax) * dx + (mundoY - ay) * dy) / len2));
    const px = ax + t * dx, py = ay + t * dy;
    const d = Math.hypot(mundoX - px, mundoY - py);
    if (d < dCara) {
      dCara = d;
      mejorCara = { cara: c, x: px, y: py, fuente: c.fuente };
    }
  }

  if (mejorEsq && (!mejorCara || dEsq <= radioEsquina * 0.55 || dEsq <= dCara + 0.08)) {
    return { p: [mejorEsq.p[0], mejorEsq.p[1], 0], iman: true, tipo: 'esquina', fuente: mejorEsq.fuente };
  }
  const punto = mejorCara ? [mejorCara.x, mejorCara.y] : [mundoX, mundoY];
  const q = desde ? escuadrar(desde, punto, caras, Math.min(0.09, radioCara * 0.55), mejorCara?.cara) : punto;
  return { p: [...q, 0], iman: !!mejorCara || q !== punto, tipo: mejorCara ? 'cara' : null, fuente: mejorCara?.fuente ?? null };
}

/**
 * Tramos de escala gráfica cuya mitad y cuartos son siempre exactos (sin redondeos engañosos).
 */
export const ESCALAS_GRAFICAS = [0.1, 0.2, 0.4, 0.8, 1, 2, 4, 8, 10, 20];

function decimalesExactos(v) {
  if (Math.abs(v - Math.round(v)) < 1e-6) return 0;
  if (Math.abs(v * 10 - Math.round(v * 10)) < 1e-6) return 1;
  return 2;
}

/**
 * Calcula una escala gráfica exacta para la escala actual en píxeles por metro.
 * Garantiza que la marca intermedia es exactamente la mitad de la marca final.
 */
export function calcularEscalaGrafica(pxPorMetro, { objetivoPx = 92, minPx = 72, maxPx = 148 } = {}) {
  const ppm = Math.max(0.5, pxPorMetro);
  let mejorM = null;
  let mejorDif = Infinity;
  for (const m of ESCALAS_GRAFICAS) {
    const px = m * ppm;
    if (px >= minPx && px <= maxPx) {
      const dif = Math.abs(px - objetivoPx);
      if (dif < mejorDif) { mejorDif = dif; mejorM = m; }
    }
  }
  if (mejorM === null) {
    let mejorLog = Infinity;
    for (const m of ESCALAS_GRAFICAS) {
      const px = m * ppm;
      const dif = Math.abs(Math.log(Math.max(1e-3, px) / objetivoPx));
      if (dif < mejorLog) { mejorLog = dif; mejorM = m; }
    }
  }
  const mitad = mejorM / 2;
  return {
    metros: mejorM,
    mitad,
    barraPx: Math.max(24, Math.round(mejorM * ppm)),
    etiqueta0: '0',
    etiquetaMitad: num(mitad, decimalesExactos(mitad)),
    etiquetaFin: `${num(mejorM, decimalesExactos(mejorM))} m`,
  };
}

/** Cotas exteriores globales y de fachada principal para planos técnicos (PDF/DXF). */
export function cotasExteriores(piso) {
  const [minX, minY, maxX, maxY] = cajaPoligono(piso.datos.muros.flatMap(planta));
  const [allMinX, allMinY, allMaxX, allMaxY] = cajaPiso(piso);

  // Cadena de huecos en la fachada superior (muros en minY)
  const huecosNorte = piso.datos.huecos
    .filter((h) => !h.giro && Math.abs(h.caja[1] - minY) < 0.05 && (h.caja[2] - h.caja[0]) > (h.caja[3] - h.caja[1]))
    .sort((a, b) => a.caja[0] - b.caja[0]);
  const cadenaNorte = [];
  if (huecosNorte.length) {
    let cursor = minX;
    for (const h of huecosNorte) {
      if (h.caja[0] - cursor > 0.08) cadenaNorte.push([cursor, h.caja[0]]);
      cadenaNorte.push([h.caja[0], h.caja[2]]);
      cursor = h.caja[2];
    }
    if (maxX - cursor > 0.08) cadenaNorte.push([cursor, maxX]);
  }

  return {
    envolventeMuros: [minX, minY, maxX, maxY],
    envolventeTotal: [allMinX, allMinY, allMaxX, allMaxY],
    anchoTotal: maxX - minX,
    fondoMuros: maxY - minY,
    fondoTotal: allMaxY - allMinY,
    cadenaNorte,
  };
}

/** Altura de techo resumida por estancia para fichas y cuadros. */
export function resumenAlturas(piso) {
  const grupos = new Map();
  for (const e of piso.datos.espacios) {
    if (e.techo.z === null || e.exterior || e.parteDe) continue;
    const clave = e.techo.z.toFixed(2);
    if (!grupos.has(clave)) grupos.set(clave, { z: e.techo.z, fuente: e.techo.fuente, margen: e.techo.margen, espacios: [] });
    grupos.get(clave).espacios.push(e.nombre);
    for (const tb of e.techosBajos ?? []) {
      const cb = tb.z.toFixed(2);
      if (!grupos.has(cb)) grupos.set(cb, { z: tb.z, fuente: tb.fuente, margen: tb.margen, espacios: [] });
      grupos.get(cb).espacios.push(`${e.nombre} (paso)`);
    }
  }
  return [...grupos.values()].sort((a, b) => b.z - a.z);
}

// ============================================================================
// Colocación automática de rótulos y cotas evitando equipamiento, muebles,
// arcos de puerta, cotas y otros rótulos (sin coordenadas fijas por estancia).
// ============================================================================

const EQ_NO_BLOQUEA = new Set(['losa', 'frente', 'espejo', 'muebleAlto', 'muebleBajo', 'cuadroInstalaciones']);

function areaSolapeCajas(a, b) {
  const dx = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  const dy = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  return dx > 0 && dy > 0 ? dx * dy : 0;
}

function expandirCaja(c, m) {
  return [c[0] - m, c[1] - m, c[2] + m, c[3] + m];
}

function solapeSegCaja(eje, pos, a, b, caja, margen = 0) {
  if (eje === 'x') {
    if (pos < caja[1] - margen || pos > caja[3] + margen) return 0;
    return Math.max(0, Math.min(b, caja[2] + margen) - Math.max(a, caja[0] - margen));
  }
  if (pos < caja[0] - margen || pos > caja[2] + margen) return 0;
  return Math.max(0, Math.min(b, caja[3] + margen) - Math.max(a, caja[1] - margen));
}

function puntoEnArco(arco, x, y, pad = 0) {
  const [x0, y0, x1, y1] = arco.caja;
  if (x < x0 - pad || x > x1 + pad || y < y0 - pad || y > y1 + pad) return false;
  return Math.hypot(x - arco.bx, y - arco.by) <= arco.r + pad;
}

function areaSolapeCajaArco(caja, arco, pad = 0) {
  const cArco = expandirCaja(arco.caja, pad);
  if (areaSolapeCajas(caja, cArco) <= 0) return 0;
  const [x0, y0, x1, y1] = caja;
  let dentro = 0;
  for (let i = 0; i < 3; i++) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / 3;
    for (let j = 0; j < 3; j++) {
      const y = y0 + ((y1 - y0) * (j + 0.5)) / 3;
      if (puntoEnArco(arco, x, y, pad)) dentro++;
    }
  }
  return (dentro / 9) * (x1 - x0) * (y1 - y0);
}

function solapeSegArco(eje, pos, a, b, arco, pad = 0) {
  const cArco = expandirCaja(arco.caja, pad);
  const r = arco.r + pad;
  if (eje === 'x') {
    if (pos < cArco[1] || pos > cArco[3]) return 0;
    const dy = pos - arco.by;
    if (Math.abs(dy) >= r) return 0;
    const dx = Math.sqrt(r * r - dy * dy);
    const i0 = Math.max(a, cArco[0], arco.bx - dx);
    const i1 = Math.min(b, cArco[2], arco.bx + dx);
    return Math.max(0, i1 - i0);
  }
  if (pos < cArco[0] || pos > cArco[2]) return 0;
  const dx = pos - arco.bx;
  if (Math.abs(dx) >= r) return 0;
  const dy = Math.sqrt(r * r - dx * dx);
  const i0 = Math.max(a, cArco[1], arco.by - dy);
  const i1 = Math.min(b, cArco[3], arco.by + dy);
  return Math.max(0, i1 - i0);
}

function puntosFueraPoligono(pol, caja) {
  const [x0, y0, x1, y1] = caja;
  const xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
  const pts = [
    [x0, y0], [x1, y0], [x1, y1], [x0, y1],
    [xm, y0], [xm, y1], [x0, ym], [x1, ym], [xm, ym],
  ];
  let fuera = 0;
  for (const [x, y] of pts) {
    if (!dentroPoligono(pol, x, y)) fuera++;
  }
  return fuera;
}

/** Parte un nombre de estancia en 1 o 2 líneas compactas. */
export function lineasNombreEspacio(nombre, anchoDisp) {
  const limpio = nombre.replace(/\s*\([^)]*\)\s*/g, '').trim();
  if (limpio.length <= 12 || (limpio.length <= 15 && anchoDisp >= 3.2)) return [limpio];
  const palabras = limpio.split(/\s+/);
  if (palabras.length <= 1) return [limpio];
  const mitad = Math.ceil(palabras.length / 2);
  return [palabras.slice(0, mitad).join(' '), palabras.slice(mitad).join(' ')];
}

function arcosPuertas(piso) {
  const arcos = [];
  for (const h of piso.datos.huecos) {
    const geo = geometriaHueco(piso, h);
    for (const hj of geo.hojas) {
      if (hj.tipo !== 'abatible' || !hj.dibujarArco) continue;
      const [bx, by] = hj.bisagra;
      const [cx, cy] = hj.cerrado;
      const [ax, ay] = hj.abierto;
      arcos.push({
        bx,
        by,
        r: hj.len,
        caja: [
          Math.min(bx, cx, ax),
          Math.min(by, cy, ay),
          Math.max(bx, cx, ax),
          Math.max(by, cy, ay),
        ],
      });
    }
  }
  return arcos;
}

function giroEstancia(pol, muros) {
  let giro = 0, largo = 0;
  pol.forEach(([x, y], i) => {
    const [u, v] = pol[(i + 1) % pol.length], dx = u - x, dy = v - y;
    const l = Math.hypot(dx, dy);
    if (Math.min(Math.abs(dx), Math.abs(dy)) < 1e-6 || l <= largo) return;
    largo = l;
    const a = Math.atan2(dy, dx) * 180 / Math.PI;
    giro = a - 90 * Math.round(a / 90);
  });
  // Las coordenadas de los vértices se redondean al milímetro en los datos.
  return giro ? muros.find(m => m.giro && Math.abs(m.giro - giro) < 0.05)?.giro ?? giro : 0;
}

function franjasMaximas(pol, eje) {
  const coords = [...new Set(pol.map((p) => p[eje === 'x' ? 1 : 0]))].sort((a, b) => a - b);
  const todas = [];
  let maxLen = 0;
  for (let i = 0; i + 1 < coords.length; i++) {
    const v0 = coords[i], v1 = coords[i + 1];
    if (v1 - v0 < 0.08) continue;
    const mid = (v0 + v1) / 2;
    for (const [a, b] of segmentosEnLinea(pol, eje, mid)) {
      const len = b - a;
      if (len > maxLen) maxLen = len;
      todas.push({ a, b, len, vMin: v0, vMax: v1 });
    }
  }
  return { maxLen, franjas: todas.filter((f) => f.len >= maxLen - 0.015) };
}

function cajaTextoCota(eje, pos, a, b, ladoTexto, tFrac) {
  const tw = 0.44, th = 0.20, off = 0.13;
  if (eje === 'x') {
    const tx = a + (b - a) * tFrac;
    const ty = pos + ladoTexto * off;
    return { tx, ty, caja: [tx - tw / 2, ty - th / 2, tx + tw / 2, ty + th / 2] };
  }
  const tx = pos + ladoTexto * off;
  const ty = a + (b - a) * tFrac;
  return { tx, ty, caja: [tx - th / 2, ty - tw / 2, tx + th / 2, ty + tw / 2] };
}

function generarCandidatosCota(pol, eje, franjas, obstaculos, arcos) {
  const cands = [];
  const tOpciones = [0.5, 0.34, 0.66, 0.20, 0.80];
  for (const franja of franjas) {
    const fr = { ...franja };
    const span = fr.vMax - fr.vMin;
    const margen = Math.min(0.12, span * 0.20);
    const vIni = fr.vMin + margen;
    const vFin = fr.vMax - margen;
    const pasos = Math.max(1, Math.round((vFin - vIni) / 0.08));
    const vals = [];
    for (let k = 0; k <= pasos; k++) {
      vals.push(pasos === 0 ? (vIni + vFin) / 2 : vIni + ((vFin - vIni) * k) / pasos);
    }
    // Añadir centros de huecos libres entre obstáculos (p. ej. entre plato de ducha e inodoro)
    const bordes = [vIni, vFin];
    for (const ob of obstaculos) {
      const c0 = eje === 'x' ? ob.caja[1] : ob.caja[0];
      const c1 = eje === 'x' ? ob.caja[3] : ob.caja[2];
      if (c0 > vIni && c0 < vFin) bordes.push(c0);
      if (c1 > vIni && c1 < vFin) bordes.push(c1);
    }
    bordes.sort((a, b) => a - b);
    for (let i = 0; i + 1 < bordes.length; i++) {
      if (bordes[i + 1] - bordes[i] >= 0.06) vals.push((bordes[i] + bordes[i + 1]) / 2);
    }

    for (const pos of vals) {
      // En un trapecio los extremos cambian al desplazar la línea.
      const medio = (franja.a + franja.b) / 2;
      const tramo = segmentosEnLinea(pol, eje, pos).find(([a, b]) => a <= medio && b >= medio);
      if (!tramo) continue;
      [fr.a, fr.b] = tramo;
      fr.len = fr.b - fr.a;
      let penLinea = 0;
      for (const ob of obstaculos) {
        const sol = solapeSegCaja(eje, pos, fr.a, fr.b, ob.caja, 0.015);
        if (sol > 0) penLinea += sol * ob.pesoLinea + (ob.pesoLinea >= 10 ? 6 : 0.8);
      }
      for (const ar of arcos) {
        const sol = solapeSegArco(eje, pos, fr.a, fr.b, ar, 0.015);
        if (sol > 0) penLinea += sol * 5 + 1.0;
      }
      const distBorde = Math.min(pos - fr.vMin, fr.vMax - pos);
      const penCentro = Math.min(1.2, distBorde) * 0.45;

      // Conservar hasta 3 posiciones de texto distintas sobre cada línea limpia
      const porLinea = [];
      for (const tFrac of tOpciones) {
        let mejorLado = null;
        for (const lado of [1, -1]) {
          const { tx, ty, caja } = cajaTextoCota(eje, pos, fr.a, fr.b, lado, tFrac);
          const fuera = puntosFueraPoligono(pol, expandirCaja(caja, 0.02));
          let penTxt = fuera * 35 + Math.abs(tFrac - 0.5) * 1.2;
          for (const ob of obstaculos) {
            const area = areaSolapeCajas(expandirCaja(caja, 0.02), ob.caja);
            if (area > 0) penTxt += area * ob.pesoTexto * 45 + (ob.pesoTexto >= 10 ? 12 : 1.0);
          }
          for (const ar of arcos) {
            const area = areaSolapeCajaArco(caja, ar, 0.02);
            if (area > 0) penTxt += area * 450 + 9;
          }
          const score = penLinea + penTxt + penCentro;
          if (!mejorLado || score < mejorLado.score) {
            mejorLado = {
              p0: eje === 'x' ? [fr.a, pos] : [pos, fr.a],
              p1: eje === 'x' ? [fr.b, pos] : [pos, fr.b],
              metros: fr.len,
              eje,
              pos,
              a: fr.a,
              b: fr.b,
              ladoTexto: lado,
              tFrac,
              textoPos: [tx, ty],
              cajaTexto: caja,
              score,
            };
          }
        }
        if (mejorLado) porLinea.push(mejorLado);
      }
      porLinea.sort((a, b) => a.score - b.score);
      for (const item of porLinea.slice(0, 3)) cands.push(item);
    }
  }

  cands.sort((a, b) => a.score - b.score);
  const elegidos = [];
  for (const c of cands) {
    if (elegidos.length >= 16) break;
    if (elegidos.every((e) => Math.abs(e.pos - c.pos) >= 0.10 || Math.abs(e.tFrac - c.tFrac) >= 0.20)) {
      elegidos.push(c);
    }
  }
  return elegidos.length ? elegidos : cands.slice(0, 8);
}

/**
 * Calcula una colocación conjunta libre de solapes para rótulos y cotas interiores
 * de todas las estancias, evitando equipamiento fijo, mobiliario, arcos de puerta,
 * cotas y otros rótulos.
 */
export function disponerAnotaciones(piso, { incluirMuebles = true } = {}) {
  const arcosTodos = arcosPuertas(piso);
  const obsTodos = [];

  for (const q of piso.datos.equipamiento) {
    if (EQ_NO_BLOQUEA.has(q.tipo)) continue;
    const poligono = planta(q);
    const esDucha = q.tipo === 'platoDucha';
    const esSanitario = q.tipo === 'inodoro' || q.tipo === 'lavabo' || q.tipo === 'fregadero' || q.tipo === 'placa';
    obsTodos.push({
      caja: cajaPoligono(poligono), poligono,
      tipo: 'equipamiento',
      pesoLinea: esDucha ? 2.5 : esSanitario ? 40 : 18,
      pesoTexto: esDucha ? 12 : esSanitario ? 45 : 22,
    });
  }
  if (incluirMuebles) {
    for (const m of piso.datos.muebles) {
      const poligono = planta(m);
      const esAlfombra = m.tipo === 'alfombra';
      obsTodos.push({
        caja: cajaPoligono(poligono), poligono,
        tipo: esAlfombra ? 'alfombra' : 'mueble',
        pesoLinea: esAlfombra ? 0.3 : 12,
        pesoTexto: esAlfombra ? 0.4 : 16,
      });
    }
  }

  const resultado = new Map();
  const etiquetasColocadas = [];

  // Ordenar de estancias más ajustadas a más amplias para dar prioridad a baños y vestíbulo
  const espacios = piso.datos.espacios
    .filter((e) => !e.parteDe)
    .sort((a, b) => piso.superficie(a.id) - piso.superficie(b.id));

  for (const e of espacios) {
    const pol = e.poligono;
    const cajaEsp = cajaPoligono(pol);
    const [ex0, ey0, ex1, ey1] = cajaEsp;
    const ew = ex1 - ex0, eh = ey1 - ey0;
    const cajaBusca = expandirCaja(cajaEsp, 0.08);
    const obs = obsTodos.filter((o) => areaSolapeCajas(o.caja, cajaBusca) > 0);
    const arcos = arcosTodos.filter((a) => areaSolapeCajas(a.caja, cajaBusca) > 0);

    // Buscar las dos cotas en los ejes de la pared oblicua más larga.
    // El nombre se conserva horizontal, también en la lámina impresa.
    const giro = giroEstancia(pol, piso.datos.muros);
    const marco = { caja: cajaEsp, giro };
    const local = p => aLocal(marco, p);
    const cajaLocal = caja => giro ? cajaPoligono(planta({ caja }).map(local)) : caja;
    const contorno = giro ? pol.map(local) : pol;
    const obstaculos = giro ? obs.map(o => ({ ...o, caja: cajaPoligono(o.poligono.map(local)) })) : obs;
    const barridos = giro ? arcos.map(o => {
      const [bx, by] = local([o.bx, o.by]);
      return { ...o, bx, by, caja: cajaLocal(o.caja) };
    }) : arcos;
    const { maxLen: maxH, franjas: franjasH } = franjasMaximas(contorno, 'x');
    const { maxLen: maxV, franjas: franjasV } = franjasMaximas(contorno, 'y');
    const candsH = generarCandidatosCota(contorno, 'x', franjasH, obstaculos, barridos);
    const candsV = generarCandidatosCota(contorno, 'y', franjasV, obstaculos, barridos);

    const area = piso.superficie(e.id);
    const compacto = maxH < 1.55 || maxV < 1.25;
    const lineas = lineasNombreEspacio(e.nombre, maxH);
    const areaTxt = `${num(area, 2)} m²`;
    const maxChars = Math.max(...lineas.map((l) => l.length), areaTxt.length);
    const tieneAltura = e.techo.z !== null && e.techo.z < piso.datos.alturas.libre.valor - 0.01;
    const wEtiq = Math.max(0.46, Math.min(1.15, maxChars * (compacto ? 0.068 : 0.082) + 0.10));
    const hEtiq = (lineas.length > 1 ? 0.44 : 0.30) + (tieneAltura ? 0.10 : 0);

    const centro = centroVisualEspacio(e);
    const paso = Math.max(0.06, Math.min(0.14, Math.min(ew, eh) / 14));
    const candsEtiq = [];
    for (let x = ex0 + paso * 0.6; x <= ex1 - paso * 0.6; x += paso) {
      for (let y = ey0 + paso * 0.6; y <= ey1 - paso * 0.6; y += paso) {
        if (!dentroPoligono(pol, x, y)) continue;
        const caja = [x - wEtiq / 2, y - hEtiq / 2, x + wEtiq / 2, y + hEtiq / 2];
        const fuera = puntosFueraPoligono(pol, expandirCaja(caja, 0.05));
        const db = alBorde(pol, x, y).d;
        let score = fuera * 32 - Math.min(0.45, db) * 0.8 + Math.hypot(x - centro.x, y - centro.y) * 0.18;
        let sobreMueble = false;

        for (const ob of obs) {
          const sol = areaSolapeCajas(expandirCaja(caja, 0.04), ob.caja);
          if (sol > 0) {
            score += sol * ob.pesoTexto * 45 + (ob.pesoTexto >= 6 ? 10 : 0.3);
            if (ob.tipo === 'mueble') sobreMueble = true;
          }
        }
        for (const ar of arcos) {
          const sol = areaSolapeCajaArco(caja, ar, 0.04);
          if (sol > 0) score += sol * 550 + 12;
        }
        for (const prev of etiquetasColocadas) {
          const sol = areaSolapeCajas(expandirCaja(caja, 0.05), prev);
          if (sol > 0) score += sol * 800 + 25;
        }
        candsEtiq.push({ x, y, caja, score, sobreMueble });
      }
    }

    candsEtiq.sort((a, b) => a.score - b.score);
    const topEtiq = [];
    for (const c of candsEtiq) {
      if (topEtiq.length >= 16) break;
      if (topEtiq.every((p) => Math.hypot(p.x - c.x, p.y - c.y) >= 0.14)) topEtiq.push(c);
    }
    if (!topEtiq.length) {
      const caja = [centro.x - wEtiq / 2, centro.y - hEtiq / 2, centro.x + wEtiq / 2, centro.y + hEtiq / 2];
      topEtiq.push({ x: centro.x, y: centro.y, caja, score: 0, sobreMueble: false });
    }

    const fallbackH = {
      p0: [ex0, centro.y], p1: [ex1, centro.y], metros: ew, eje: 'x', pos: centro.y, a: ex0, b: ex1,
      ladoTexto: -1, tFrac: 0.5, textoPos: [(ex0 + ex1) / 2, centro.y - 0.13],
      cajaTexto: [(ex0 + ex1) / 2 - 0.22, centro.y - 0.23, (ex0 + ex1) / 2 + 0.22, centro.y - 0.03],
      score: 0,
    };
    const fallbackV = {
      p0: [centro.x, ey0], p1: [centro.x, ey1], metros: eh, eje: 'y', pos: centro.x, a: ey0, b: ey1,
      ladoTexto: -1, tFrac: 0.5, textoPos: [centro.x - 0.13, (ey0 + ey1) / 2],
      cajaTexto: [centro.x - 0.23, (ey0 + ey1) / 2 - 0.22, centro.x - 0.03, (ey0 + ey1) / 2 + 0.22],
      score: 0,
    };
    const listaH = candsH.length ? candsH : [fallbackH];
    const listaV = candsV.length ? candsV : [fallbackV];

    // Optimización conjunta: rótulo + cota horizontal + cota vertical
    let mejor = null;
    for (const et of topEtiq) {
      const etExp = cajaLocal(expandirCaja(et.caja, 0.05));
      for (const ch of listaH) {
        let pen = et.score + ch.score;
        if (ch.metros >= 0.7) {
          const solLineHEt = solapeSegCaja('x', ch.pos, ch.a, ch.b, etExp, 0.03);
          if (solLineHEt > 0) pen += solLineHEt * 35 + 14;
          const solTxtHEt = areaSolapeCajas(expandirCaja(ch.cajaTexto, 0.04), etExp);
          if (solTxtHEt > 0) pen += solTxtHEt * 900 + 28;
        }
        for (const cv of listaV) {
          let penTot = pen + cv.score;
          if (cv.metros >= 0.7) {
            const solLineVEt = solapeSegCaja('y', cv.pos, cv.a, cv.b, etExp, 0.03);
            if (solLineVEt > 0) penTot += solLineVEt * 35 + 14;
            const solTxtVEt = areaSolapeCajas(expandirCaja(cv.cajaTexto, 0.04), etExp);
            if (solTxtVEt > 0) penTot += solTxtVEt * 900 + 28;
          }
          if (ch.metros >= 0.7 && cv.metros >= 0.7) {
            const solTxtHV = areaSolapeCajas(expandirCaja(ch.cajaTexto, 0.04), expandirCaja(cv.cajaTexto, 0.04));
            if (solTxtHV > 0) penTot += solTxtHV * 900 + 28;
            if (solapeSegCaja('y', cv.pos, cv.a, cv.b, expandirCaja(ch.cajaTexto, 0.04), 0.02) > 0) penTot += 18;
            if (solapeSegCaja('x', ch.pos, ch.a, ch.b, expandirCaja(cv.cajaTexto, 0.04), 0.02) > 0) penTot += 18;
          }
          if (!mejor || penTot < mejor.penTot) {
            mejor = { et, ch, cv, penTot };
          }
        }
      }
    }

    etiquetasColocadas.push(mejor.et.caja);
    // Franja interior real en torno al rótulo (para que no se salga de su habitación en móvil)
    const segsH = segmentosEnLinea(pol, 'x', mejor.et.y);
    const segH = segsH.find(([a, b]) => mejor.et.x >= a - 0.02 && mejor.et.x <= b + 0.02) ?? [ex0, ex1];
    const segsV = segmentosEnLinea(pol, 'y', mejor.et.x);
    const segV = segsV.find(([a, b]) => mejor.et.y >= a - 0.02 && mejor.et.y <= b + 0.02) ?? [ey0, ey1];
    const alPlano = c => ({
      p0: aPlano(marco, c.p0), p1: aPlano(marco, c.p1), metros: c.metros,
      eje: c.eje, ladoTexto: c.ladoTexto, textoPos: aPlano(marco, c.textoPos),
      cajaTexto: giro ? cajaPoligono(planta({ caja: c.cajaTexto }).map(p => aPlano(marco, p))) : c.cajaTexto,
      ...(giro && { angulo: giro + (c.eje === 'x' ? 0 : -90) }),
    });
    resultado.set(e.id, {
      etiqueta: {
        x: mejor.et.x,
        y: mejor.et.y,
        w: wEtiq,
        h: hEtiq,
        caja: mejor.et.caja,
        cajaLibre: [segH[0], segV[0], segH[1], segV[1]],
        compacto,
        sobreMueble: mejor.et.sobreMueble,
      },
      cotas: {
        horizontal: alPlano(mejor.ch),
        vertical: alPlano(mejor.cv),
        ancho: mejor.ch.metros,
        largo: mejor.cv.metros,
      },
    });
  }

  return resultado;
}
