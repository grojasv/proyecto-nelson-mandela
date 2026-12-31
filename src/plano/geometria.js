// Geometría arquitectónica 2D derivada de src/nucleo/piso.js (sin DOM, sin medidas fijas).
// Usada por el plano interactivo SVG, la miniatura de portada, el DXF y el PDF a escala 1:50.
import { dentroPoligono } from '../nucleo/piso.js';

export const Z_CORTE_PLANTA = 1.2;

/** Calcula la caja envolvente [minX, minY, maxX, maxY] de todo el piso. */
export function cajaPiso(piso, { incluirMuebles = false } = {}) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const mete = (x, y) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };
  const meteCaja = ([x0, y0, x1, y1]) => { mete(x0, y0); mete(x1, y1); };
  for (const e of piso.datos.espacios) for (const [x, y] of e.poligono) mete(x, y);
  for (const m of piso.datos.muros) meteCaja(m.caja);
  for (const q of piso.datos.equipamiento) meteCaja(q.caja);
  if (incluirMuebles) for (const f of piso.datos.muebles) meteCaja(f.caja);
  return [minX, minY, maxX, maxY];
}

/** Sólidos de muro cortados por el plano horizontal z = Z_CORTE_PLANTA. */
export function solidosEnCorte(piso, zCorte = Z_CORTE_PLANTA) {
  return piso.solidos.filter((s) => s.z[0] < zCorte && s.z[1] > zCorte);
}

/** Distancia mínima desde (x, y) a cualquier arista de un polígono. */
function distanciaABordePoligono(pol, x, y) {
  let minD = Infinity;
  for (let i = 0; i < pol.length; i++) {
    const [ax, ay] = pol[i], [bx, by] = pol[(i + 1) % pol.length];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 1e-12 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
    const d = Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
    if (d < minD) minD = d;
  }
  return minD;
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
      const d = distanciaABordePoligono(pol, x, y);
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
        const d = distanciaABordePoligono(pol, x, y);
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
    for (const { caja: [x0, y0, x1, y1] } of obs) {
      const d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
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
    if (horizontal) {
      if (dentroPoligono(e.poligono, cx, cy - paso)) return -1;
      if (dentroPoligono(e.poligono, cx, cy + paso)) return 1;
      const c = centroVisualEspacio(e);
      return c.y < cy ? -1 : 1;
    }
    if (dentroPoligono(e.poligono, cx - paso, cy)) return -1;
    if (dentroPoligono(e.poligono, cx + paso, cy)) return 1;
    const c = centroVisualEspacio(e);
    return c.x < cx ? -1 : 1;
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
    if (hoja.tipo === 'fija') {
      const p0 = horizontal ? [a, cy] : [cx, a];
      const p1 = horizontal ? [b, cy] : [cx, b];
      return { tipo: 'fija', a, b, len, p0, p1 };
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
      tipo: 'abatible',
      a,
      b,
      len,
      dir,
      bisagra,
      cerrado,
      abierto,
      angCerrado,
      angAbierto,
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
  return lista.map(({ _prio, ...rest }) => rest);
}

/** Cotas exteriores globales y de fachada principal para planos técnicos (PDF/DXF). */
export function cotasExteriores(piso) {
  const muros = piso.datos.muros;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const m of muros) {
    minX = Math.min(minX, m.caja[0]);
    minY = Math.min(minY, m.caja[1]);
    maxX = Math.max(maxX, m.caja[2]);
    maxY = Math.max(maxY, m.caja[3]);
  }
  const [allMinX, allMinY, allMaxX, allMaxY] = cajaPiso(piso);

  // Cadena de huecos en la fachada superior (muros en minY)
  const huecosNorte = piso.datos.huecos
    .filter((h) => Math.abs(h.caja[1] - minY) < 0.05 && (h.caja[2] - h.caja[0]) > (h.caja[3] - h.caja[1]))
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
