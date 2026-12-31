// Dibujo arquitectónico SVG puro a partir de crearPiso(datos).
// Usa 100 unidades SVG = 1 metro (cm) para evitar cuantización tipográfica subpíxel en navegadores.
import { num, dentroPoligono } from '../nucleo/piso.js';
import {
  cajaPiso,
  cajaPoligono,
  solidosEnCorte,
  geometriaHueco,
  centroVisualEspacio,
  cotasInterioresEspacio,
} from './geometria.js';

export const NS_SVG = 'http://www.w3.org/2000/svg';
export const ESCALA_SVG = 100;

export function elSvg(tag, attrs = {}, texto = null) {
  const el = document.createElementNS(NS_SVG, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) el.setAttribute(k, String(v));
  }
  if (texto !== null) el.textContent = texto;
  return el;
}

/** Convierte metros a unidades SVG (cm) con precisión de 0,01 mm. */
export const u = (m) => Number((m * ESCALA_SVG).toFixed(2));
const f = (n) => Number(n.toFixed(2));

/** Convierte polígono en metros [[x,y], ...] a cadena SVG points. */
export const puntosSvg = (pol) => pol.map(([x, y]) => `${u(x)},${u(y)}`).join(' ');

/**
 * Punto óptimo para la etiqueta de una estancia: dentro del polígono y evitando
 * en lo posible el equipamiento fijo (encimeras, platos de ducha, sanitarios).
 */
export function puntoEtiquetaEspacio(piso, espacio) {
  const pol = espacio.poligono;
  const [x0, y0, x1, y1] = cajaPoligono(pol);
  const w = x1 - x0, h = y1 - y0;
  const fijos = piso.datos.equipamiento.filter(
    (q) => q.tipo !== 'losa' && q.tipo !== 'frente' && q.tipo !== 'espejo' && q.tipo !== 'muebleAlto'
  );
  const distBorde = (x, y) => {
    let minD = Infinity;
    for (let i = 0; i < pol.length; i++) {
      const [ax, ay] = pol[i], [bx, by] = pol[(i + 1) % pol.length];
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
      const d = Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
      if (d < minD) minD = d;
    }
    return minD;
  };
  const distFijo = (x, y) => {
    let minD = Infinity;
    for (const q of fijos) {
      const [qx0, qy0, qx1, qy1] = q.caja;
      const dx = Math.max(qx0 - x, 0, x - qx1);
      const dy = Math.max(qy0 - y, 0, y - qy1);
      const d = dx === 0 && dy === 0 ? -Math.min(x - qx0, qx1 - x, y - qy0, qy1 - y) : Math.hypot(dx, dy);
      if (d < minD) minD = d;
    }
    return minD;
  };

  let mejorX = (x0 + x1) / 2, mejorY = (y0 + y1) / 2, mejorScore = -Infinity;
  const pasos = 18;
  for (let i = 1; i < pasos; i++) {
    for (let j = 1; j < pasos; j++) {
      const x = x0 + (w * i) / pasos;
      const y = y0 + (h * j) / pasos;
      if (!dentroPoligono(pol, x, y)) continue;
      const db = distBorde(x, y);
      const df = distFijo(x, y);
      const score = Math.min(db, Math.max(-0.5, df)) + db * 0.15;
      if (score > mejorScore) { mejorScore = score; mejorX = x; mejorY = y; }
    }
  }
  if (!Number.isFinite(mejorScore)) {
    const c = centroVisualEspacio(espacio);
    return { x: c.x, y: c.y, despeje: c.radio };
  }
  return { x: mejorX, y: mejorY, despeje: Math.max(0.15, mejorScore) };
}

/** Parte un nombre de estancia largo en 1 o 2 líneas cortas. */
function lineasNombre(nombre, anchoDisp) {
  const limpio = nombre.replace(/\s*\([^)]*\)\s*/g, '').trim();
  if (limpio.length <= 12 || anchoDisp >= 2.2) return [limpio];
  const palabras = limpio.split(/\s+/);
  if (palabras.length <= 1) return [limpio];
  const mitad = Math.ceil(palabras.length / 2);
  return [palabras.slice(0, mitad).join(' '), palabras.slice(mitad).join(' ')];
}

/** Dibuja un elemento de equipamiento fijo con símbolo arquitectónico reconocible. */
export function dibujarEquipamientoSvg(q, { simplificado = false } = {}) {
  const [x0, y0, x1, y1] = q.caja;
  const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const g = elSvg('g', { class: `pl-eq pl-eq--${q.tipo}`, 'data-id': q.id });

  if (q.tipo === 'frente' || q.tipo === 'espejo') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), class: 'pl-linea-fina' }));
    return g;
  }

  if (q.tipo === 'losa') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), class: 'pl-losa' }));
    return g;
  }

  if (q.tipo === 'murete') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), class: 'pl-murete' }));
    return g;
  }

  if (q.tipo === 'barandilla') {
    const horiz = w >= h;
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), class: 'pl-barandilla' }));
    if (horiz) {
      g.append(elSvg('line', { x1: u(x0), y1: u(cy), x2: u(x1), y2: u(cy), class: 'pl-barandilla-vidrio' }));
    } else {
      g.append(elSvg('line', { x1: u(cx), y1: u(y0), x2: u(cx), y2: u(y1), class: 'pl-barandilla-vidrio' }));
    }
    return g;
  }

  if (q.tipo === 'encimera') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), class: 'pl-encimera' }));
    return g;
  }

  if (q.tipo === 'muebleBajo') {
    if (!simplificado) {
      g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), class: 'pl-modulo-bajo' }));
    }
    return g;
  }

  if (q.tipo === 'muebleAlto') {
    if (!simplificado) {
      g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), class: 'pl-mueble-alto' }));
    }
    return g;
  }

  if (q.tipo === 'columna') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), class: 'pl-equipo-lleno' }));
    g.append(elSvg('line', { x1: u(x0), y1: u(y0), x2: u(x1), y2: u(y1), class: 'pl-equipo-trazo' }));
    g.append(elSvg('line', { x1: u(x1), y1: u(y0), x2: u(x0), y2: u(y1), class: 'pl-equipo-trazo' }));
    return g;
  }

  if (q.tipo === 'huecoAparato') {
    g.append(elSvg('rect', { x: u(x0 + 0.02), y: u(y0 + 0.02), width: u(w - 0.04), height: u(h - 0.04), class: 'pl-hueco-aparato' }));
    if (!simplificado) {
      g.append(elSvg('line', { x1: u(x0 + 0.04), y1: u(y0 + 0.04), x2: u(x1 - 0.04), y2: u(y1 - 0.04), class: 'pl-hueco-aparato' }));
    }
    return g;
  }

  if (q.tipo === 'horno') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), class: 'pl-modulo-bajo' }));
    return g;
  }

  if (q.tipo === 'placa') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), rx: u(0.02), class: 'pl-equipo-contorno' }));
    const rx1 = x0 + w * 0.28, rx2 = x0 + w * 0.72;
    const ry1 = y0 + h * 0.30, ry2 = y0 + h * 0.70;
    const rGrande = Math.min(w, h) * 0.17;
    const rPeq = Math.min(w, h) * 0.13;
    for (const [px, py, r] of [[rx1, ry1, rGrande], [rx2, ry1, rPeq], [rx1, ry2, rPeq], [rx2, ry2, rGrande]]) {
      g.append(elSvg('circle', { cx: u(px), cy: u(py), r: u(r), class: 'pl-equipo-trazo' }));
      if (!simplificado) g.append(elSvg('circle', { cx: u(px), cy: u(py), r: u(r * 0.3), class: 'pl-equipo-punto' }));
    }
    return g;
  }

  if (q.tipo === 'fregadero') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), rx: u(0.03), class: 'pl-sanitario' }));
    const ins = 0.04;
    g.append(elSvg('rect', { x: u(x0 + ins), y: u(y0 + ins), width: u(Math.max(0.05, w - ins * 2)), height: u(Math.max(0.05, h - ins * 2)), rx: u(0.025), class: 'pl-equipo-trazo' }));
    g.append(elSvg('circle', { cx: u(cx), cy: u(cy), r: u(0.026), class: 'pl-equipo-trazo' }));
    return g;
  }

  if (q.tipo === 'grifo') {
    g.append(elSvg('circle', { cx: u(cx), cy: u(y1 - 0.02), r: u(0.02), class: 'pl-equipo-punto' }));
    g.append(elSvg('line', { x1: u(cx), y1: u(y1 - 0.02), x2: u(cx), y2: u(y0 - 0.04), class: 'pl-equipo-contorno' }));
    return g;
  }

  if (q.tipo === 'lavabo') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), class: 'pl-sanitario' }));
    const horiz = w >= h;
    const rx = horiz ? w * 0.34 : w * 0.30;
    const ry = horiz ? h * 0.30 : h * 0.34;
    const bx = q.frente === 'oeste' ? cx - w * 0.05 : q.frente === 'este' ? cx + w * 0.05 : cx;
    const by = q.frente === 'norte' ? cy - h * 0.05 : q.frente === 'sur' ? cy + h * 0.05 : cy;
    g.append(elSvg('ellipse', { cx: u(bx), cy: u(by), rx: u(rx), ry: u(ry), class: 'pl-equipo-trazo' }));
    g.append(elSvg('circle', { cx: u(bx), cy: u(by), r: u(0.022), class: 'pl-equipo-trazo' }));
    const gx1 = q.frente === 'oeste' ? x1 - 0.04 : q.frente === 'este' ? x0 + 0.04 : cx;
    const gy1 = q.frente === 'norte' ? y1 - 0.04 : q.frente === 'sur' ? y0 + 0.04 : cy;
    const gx2 = q.frente === 'oeste' ? bx + rx * 0.35 : q.frente === 'este' ? bx - rx * 0.35 : cx;
    const gy2 = q.frente === 'norte' ? by + ry * 0.35 : q.frente === 'sur' ? by - ry * 0.35 : cy;
    g.append(elSvg('line', { x1: u(gx1), y1: u(gy1), x2: u(gx2), y2: u(gy2), class: 'pl-equipo-contorno' }));
    return g;
  }

  if (q.tipo === 'inodoro') {
    const fDir = q.frente ?? 'norte';
    if (fDir === 'oeste' || fDir === 'este') {
      const cisW = Math.min(0.18, w * 0.28);
      const cisX = fDir === 'oeste' ? x1 - cisW : x0;
      const tazaX = fDir === 'oeste' ? x0 + (w - cisW) * 0.52 : x0 + cisW + (w - cisW) * 0.48;
      g.append(elSvg('rect', { x: u(cisX), y: u(y0 + 0.02), width: u(cisW), height: u(h - 0.04), rx: u(0.02), class: 'pl-sanitario' }));
      g.append(elSvg('ellipse', { cx: u(tazaX), cy: u(cy), rx: u((w - cisW) * 0.50), ry: u(h * 0.44), class: 'pl-sanitario' }));
      if (!simplificado) {
        g.append(elSvg('ellipse', { cx: u(tazaX + (fDir === 'oeste' ? -0.02 : 0.02)), cy: u(cy), rx: u((w - cisW) * 0.33), ry: u(h * 0.28), class: 'pl-equipo-trazo' }));
      }
    } else {
      const cisH = Math.min(0.18, h * 0.28);
      const cisY = fDir === 'norte' ? y1 - cisH : y0;
      const tazaY = fDir === 'norte' ? y0 + (h - cisH) * 0.52 : y0 + cisH + (h - cisH) * 0.48;
      g.append(elSvg('rect', { x: u(x0 + 0.02), y: u(cisY), width: u(w - 0.04), height: u(cisH), rx: u(0.02), class: 'pl-sanitario' }));
      g.append(elSvg('ellipse', { cx: u(cx), cy: u(tazaY), rx: u(w * 0.44), ry: u((h - cisH) * 0.50), class: 'pl-sanitario' }));
      if (!simplificado) {
        g.append(elSvg('ellipse', { cx: u(cx), cy: u(tazaY + (fDir === 'norte' ? -0.02 : 0.02)), rx: u(w * 0.28), ry: u((h - cisH) * 0.33), class: 'pl-equipo-trazo' }));
      }
    }
    return g;
  }

  if (q.tipo === 'platoDucha') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), class: 'pl-sanitario' }));
    const ins = 0.04;
    g.append(elSvg('rect', { x: u(x0 + ins), y: u(y0 + ins), width: u(w - ins * 2), height: u(h - ins * 2), rx: u(0.02), class: 'pl-equipo-trazo' }));
    const dx = q.desague === 'este' ? x1 - 0.20 : q.desague === 'oeste' ? x0 + 0.20 : cx;
    const dy = q.desague === 'sur' ? y1 - 0.20 : q.desague === 'norte' ? y0 + 0.20 : cy;
    for (const [px, py] of [[x0 + ins, y0 + ins], [x1 - ins, y0 + ins], [x1 - ins, y1 - ins], [x0 + ins, y1 - ins]]) {
      g.append(elSvg('line', { x1: u(px), y1: u(py), x2: u(dx), y2: u(dy), class: 'pl-ducha-pendiente' }));
    }
    g.append(elSvg('circle', { cx: u(dx), cy: u(dy), r: u(0.04), class: 'pl-sanitario' }));
    g.append(elSvg('circle', { cx: u(dx), cy: u(dy), r: u(0.015), class: 'pl-equipo-punto' }));
    return g;
  }

  if (q.tipo === 'columnaDucha') {
    const px = q.frente === 'oeste' ? x1 - 0.07 : q.frente === 'este' ? x0 + 0.07 : cx;
    const py = q.frente === 'norte' ? y1 - 0.07 : q.frente === 'sur' ? y0 + 0.07 : cy;
    g.append(elSvg('circle', { cx: u(px), cy: u(py), r: u(0.05), class: 'pl-equipo-trazo' }));
    return g;
  }

  if (q.tipo === 'armarioEmpotrado') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), class: 'pl-armario' }));
    const horiz = w >= h;
    if (horiz) {
      g.append(elSvg('line', { x1: u(x0 + 0.06), y1: u(cy), x2: u(x1 - 0.06), y2: u(cy), class: 'pl-armario-barra' }));
      const hojas = q.hojas ?? 2;
      for (let i = 1; i < hojas; i++) {
        const sx = x0 + (w * i) / hojas;
        const fy = q.frente === 'norte' ? y0 : y1;
        g.append(elSvg('line', { x1: u(sx), y1: u(fy), x2: u(sx), y2: u(fy + (q.frente === 'norte' ? 0.09 : -0.09)), class: 'pl-equipo-trazo' }));
      }
    } else {
      g.append(elSvg('line', { x1: u(cx), y1: u(y0 + 0.06), x2: u(cx), y2: u(y1 - 0.06), class: 'pl-armario-barra' }));
    }
    return g;
  }

  if (q.tipo === 'cuadroInstalaciones') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(Math.max(w, 0.04)), height: u(h), class: 'pl-equipo-contorno' }));
    return g;
  }

  g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), class: 'pl-equipo-trazo' }));
  return g;
}

/** Dibuja un mueble con símbolo arquitectónico reconocible orientado según `frente`. */
export function dibujarMuebleSvg(m) {
  const [x0, y0, x1, y1] = m.caja;
  const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const g = elSvg('g', { class: `pl-mueble pl-mueble--${m.tipo}`, 'data-id': m.id });
  const dir = m.frente ?? 'norte';

  if (m.tipo === 'alfombra') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), rx: u(0.02), class: 'pl-alfombra' }));
    g.append(elSvg('rect', { x: u(x0 + 0.07), y: u(y0 + 0.07), width: u(Math.max(0.05, w - 0.14)), height: u(Math.max(0.05, h - 0.14)), class: 'pl-alfombra-borde' }));
    return g;
  }

  if (m.tipo === 'sofa') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), rx: u(0.05), class: 'pl-mueble-relleno' }));
    const resp = 0.18, brazo = 0.15;
    if (dir === 'este' || dir === 'oeste') {
      const rx = dir === 'este' ? x0 : x1 - resp;
      const sx0 = dir === 'este' ? x0 + resp : x0;
      const sx1 = dir === 'este' ? x1 : x1 - resp;
      g.append(elSvg('rect', { x: u(rx), y: u(y0), width: u(resp), height: u(h), rx: u(0.03), class: 'pl-mueble-detalle' }));
      g.append(elSvg('rect', { x: u(sx0), y: u(y0), width: u(sx1 - sx0), height: u(brazo), rx: u(0.02), class: 'pl-mueble-detalle' }));
      g.append(elSvg('rect', { x: u(sx0), y: u(y1 - brazo), width: u(sx1 - sx0), height: u(brazo), rx: u(0.02), class: 'pl-mueble-detalle' }));
      const plazas = Math.max(2, Math.round((h - brazo * 2) / 0.65));
      for (let i = 1; i < plazas; i++) {
        const py = y0 + brazo + ((h - brazo * 2) * i) / plazas;
        g.append(elSvg('line', { x1: u(sx0), y1: u(py), x2: u(sx1), y2: u(py), class: 'pl-mueble-trazo' }));
      }
    } else {
      const ry = dir === 'sur' ? y0 : y1 - resp;
      const sy0 = dir === 'sur' ? y0 + resp : y0;
      const sy1 = dir === 'sur' ? y1 : y1 - resp;
      g.append(elSvg('rect', { x: u(x0), y: u(ry), width: u(w), height: u(resp), rx: u(0.03), class: 'pl-mueble-detalle' }));
      g.append(elSvg('rect', { x: u(x0), y: u(sy0), width: u(brazo), height: u(sy1 - sy0), rx: u(0.02), class: 'pl-mueble-detalle' }));
      g.append(elSvg('rect', { x: u(x1 - brazo), y: u(sy0), width: u(brazo), height: u(sy1 - sy0), rx: u(0.02), class: 'pl-mueble-detalle' }));
    }
    return g;
  }

  if (m.tipo === 'cama') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), rx: u(0.03), class: 'pl-mueble-relleno' }));
    const cab = 0.08;
    const horiz = dir === 'oeste' || dir === 'este';
    if (horiz) {
      const cabX = dir === 'oeste' ? x1 - cab : x0;
      g.append(elSvg('rect', { x: u(cabX), y: u(y0), width: u(cab), height: u(h), class: 'pl-mueble-cabecero' }));
      const numAlm = h >= 1.15 ? 2 : 1;
      const almW = 0.34, almPad = 0.08;
      const almX = dir === 'oeste' ? x1 - cab - 0.06 - almW : x0 + cab + 0.06;
      const almH = (h - almPad * (numAlm + 1)) / numAlm;
      for (let i = 0; i < numAlm; i++) {
        g.append(elSvg('rect', {
          x: u(almX), y: u(y0 + almPad + i * (almH + almPad)),
          width: u(almW), height: u(almH), rx: u(0.06), class: 'pl-mueble-detalle',
        }));
      }
      const dobX = dir === 'oeste' ? x1 - w * 0.34 : x0 + w * 0.34;
      g.append(elSvg('line', { x1: u(dobX), y1: u(y0 + 0.02), x2: u(dobX), y2: u(y1 - 0.02), class: 'pl-mueble-trazo' }));
      g.append(elSvg('line', { x1: u(dobX + (dir === 'oeste' ? -0.10 : 0.10)), y1: u(y0 + 0.02), x2: u(dobX + (dir === 'oeste' ? -0.10 : 0.10)), y2: u(y1 - 0.02), class: 'pl-mueble-trazo-suave' }));
    } else {
      const cabY = dir === 'norte' ? y1 - cab : y0;
      g.append(elSvg('rect', { x: u(x0), y: u(cabY), width: u(w), height: u(cab), class: 'pl-mueble-cabecero' }));
      const numAlm = w >= 1.15 ? 2 : 1;
      const almH = 0.34, almPad = 0.08;
      const almY = dir === 'norte' ? y1 - cab - 0.06 - almH : y0 + cab + 0.06;
      const almW = (w - almPad * (numAlm + 1)) / numAlm;
      for (let i = 0; i < numAlm; i++) {
        g.append(elSvg('rect', {
          x: u(x0 + almPad + i * (almW + almPad)), y: u(almY),
          width: u(almW), height: u(almH), rx: u(0.06), class: 'pl-mueble-detalle',
        }));
      }
      const dobY = dir === 'norte' ? y1 - h * 0.34 : y0 + h * 0.34;
      g.append(elSvg('line', { x1: u(x0 + 0.02), y1: u(dobY), x2: u(x1 - 0.02), y2: u(dobY), class: 'pl-mueble-trazo' }));
    }
    return g;
  }

  if (m.tipo === 'silla' || m.tipo === 'sillaTerraza') {
    g.append(elSvg('rect', { x: u(x0 + 0.02), y: u(y0 + 0.02), width: u(w - 0.04), height: u(h - 0.04), rx: u(0.05), class: 'pl-mueble-relleno' }));
    const r = 0.07;
    if (dir === 'este') g.append(elSvg('rect', { x: u(x0 + 0.02), y: u(y0 + 0.02), width: u(r), height: u(h - 0.04), rx: u(0.02), class: 'pl-mueble-cabecero' }));
    else if (dir === 'oeste') g.append(elSvg('rect', { x: u(x1 - 0.02 - r), y: u(y0 + 0.02), width: u(r), height: u(h - 0.04), rx: u(0.02), class: 'pl-mueble-cabecero' }));
    else if (dir === 'sur') g.append(elSvg('rect', { x: u(x0 + 0.02), y: u(y0 + 0.02), width: u(w - 0.04), height: u(r), rx: u(0.02), class: 'pl-mueble-cabecero' }));
    else g.append(elSvg('rect', { x: u(x0 + 0.02), y: u(y1 - 0.02 - r), width: u(w - 0.04), height: u(r), rx: u(0.02), class: 'pl-mueble-cabecero' }));
    return g;
  }

  if (m.tipo === 'mesaComedor' || m.tipo === 'mesaCentro' || m.tipo === 'mesaTerraza' || m.tipo === 'escritorio') {
    const rx = m.tipo === 'mesaCentro' ? 0.06 : 0.02;
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), rx: u(rx), class: 'pl-mueble-relleno' }));
    if (m.tipo === 'mesaTerraza') {
      g.append(elSvg('circle', { cx: u(cx), cy: u(cy), r: u(Math.min(w, h) * 0.44), class: 'pl-mueble-trazo' }));
    } else if (m.tipo === 'escritorio') {
      const pad = 0.08;
      if (dir === 'este' || dir === 'oeste') {
        const tx = dir === 'este' ? x1 - 0.24 : x0 + 0.06;
        g.append(elSvg('rect', { x: u(tx), y: u(cy - 0.22), width: u(0.18), height: u(0.44), rx: u(0.02), class: 'pl-mueble-trazo-suave' }));
      } else {
        g.append(elSvg('rect', { x: u(cx - 0.22), y: u(y0 + pad), width: u(0.44), height: u(0.18), rx: u(0.02), class: 'pl-mueble-trazo-suave' }));
      }
    }
    return g;
  }

  if (m.tipo === 'muebleTv') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), rx: u(0.02), class: 'pl-mueble-relleno' }));
    const pG = 0.04;
    if (dir === 'oeste' || dir === 'este') {
      const px = dir === 'oeste' ? x1 - pG - 0.05 : x0 + 0.05;
      g.append(elSvg('rect', { x: u(px), y: u(y0 + h * 0.16), width: u(pG), height: u(h * 0.68), class: 'pl-mueble-cabecero' }));
    } else {
      const py = dir === 'norte' ? y1 - pG - 0.05 : y0 + 0.05;
      g.append(elSvg('rect', { x: u(x0 + w * 0.16), y: u(py), width: u(w * 0.68), height: u(pG), class: 'pl-mueble-cabecero' }));
    }
    return g;
  }

  if (m.tipo === 'planta') {
    const r = Math.min(w, h) * 0.46;
    g.append(elSvg('circle', { cx: u(cx), cy: u(cy), r: u(r), class: 'pl-planta' }));
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      g.append(elSvg('line', {
        x1: u(cx), y1: u(cy),
        x2: u(cx + Math.cos(a) * r * 0.85), y2: u(cy + Math.sin(a) * r * 0.85),
        class: 'pl-planta-hoja',
      }));
    }
    g.append(elSvg('circle', { cx: u(cx), cy: u(cy), r: u(r * 0.25), class: 'pl-mueble-detalle' }));
    return g;
  }

  if (m.tipo === 'armario') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), class: 'pl-armario' }));
    g.append(elSvg('line', { x1: u(x0), y1: u(y0), x2: u(x1), y2: u(y1), class: 'pl-mueble-trazo-suave' }));
    g.append(elSvg('line', { x1: u(x1), y1: u(y0), x2: u(x0), y2: u(y1), class: 'pl-mueble-trazo-suave' }));
    return g;
  }

  if (m.tipo === 'mesilla') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), rx: u(0.02), class: 'pl-mueble-relleno' }));
    g.append(elSvg('circle', { cx: u(cx), cy: u(cy), r: u(Math.min(w, h) * 0.22), class: 'pl-mueble-trazo-suave' }));
    return g;
  }

  g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(w), height: u(h), class: 'pl-mueble-relleno' }));
  return g;
}

/** Dibuja un hueco (carpintería, vidrio, hoja y arco de apertura) en SVG. */
export function dibujarHuecoSvg(piso, h, { simplificado = false } = {}) {
  const geo = geometriaHueco(piso, h);
  const [x0, y0, x1, y1] = h.caja;
  const g = elSvg('g', { class: `pl-hueco pl-hueco--${h.tipo}`, 'data-id': h.id });

  if (h.tipo === 'paso') {
    if (geo.horizontal) {
      g.append(elSvg('line', { x1: u(x0), y1: u(y0), x2: u(x1), y2: u(y0), class: 'pl-paso' }));
      g.append(elSvg('line', { x1: u(x0), y1: u(y1), x2: u(x1), y2: u(y1), class: 'pl-paso' }));
    } else {
      g.append(elSvg('line', { x1: u(x0), y1: u(y0), x2: u(x0), y2: u(y1), class: 'pl-paso' }));
      g.append(elSvg('line', { x1: u(x1), y1: u(y0), x2: u(x1), y2: u(y1), class: 'pl-paso' }));
    }
    return g;
  }

  if (h.tipo === 'ventana' || h.tipo === 'balconera') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(x1 - x0), height: u(y1 - y0), class: 'pl-ventana-caja' }));
    const sep = Math.min(0.024, geo.grosor * 0.14);
    if (geo.horizontal) {
      g.append(elSvg('line', { x1: u(x0), y1: u(geo.cy - sep), x2: u(x1), y2: u(geo.cy - sep), class: 'pl-carpinteria' }));
      g.append(elSvg('line', { x1: u(x0), y1: u(geo.cy + sep), x2: u(x1), y2: u(geo.cy + sep), class: 'pl-carpinteria' }));
    } else {
      g.append(elSvg('line', { x1: u(geo.cx - sep), y1: u(y0), x2: u(geo.cx - sep), y2: u(y1), class: 'pl-carpinteria' }));
      g.append(elSvg('line', { x1: u(geo.cx + sep), y1: u(y0), x2: u(geo.cx + sep), y2: u(y1), class: 'pl-carpinteria' }));
    }
    const marco = Math.min(0.055, h.marco ?? 0.05);
    const puntosMarco = new Set([geo.horizontal ? x0 : y0, geo.horizontal ? x1 : y1]);
    for (const hj of geo.hojas) { puntosMarco.add(hj.a); puntosMarco.add(hj.b); }
    for (const p of puntosMarco) {
      if (geo.horizontal) {
        g.append(elSvg('line', { x1: u(p), y1: u(y0), x2: u(p), y2: u(y1), class: 'pl-carpinteria-marco' }));
      } else {
        g.append(elSvg('line', { x1: u(x0), y1: u(p), x2: u(x1), y2: u(p), class: 'pl-carpinteria-marco' }));
      }
    }
    if (h.celosia && !simplificado && !geo.horizontal) {
      const n = 7;
      for (let i = 1; i < n; i++) {
        const py = y0 + ((y1 - y0) * i) / n;
        g.append(elSvg('line', { x1: u(x0), y1: u(py), x2: u(x0 + marco), y2: u(py), class: 'pl-carpinteria' }));
      }
    }
  }

  if (h.tipo === 'puerta') {
    const j = 0.035;
    if (geo.horizontal) {
      g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(j), height: u(y1 - y0), class: 'pl-puerta-jamba' }));
      g.append(elSvg('rect', { x: u(x1 - j), y: u(y0), width: u(j), height: u(y1 - y0), class: 'pl-puerta-jamba' }));
    } else {
      g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(x1 - x0), height: u(j), class: 'pl-puerta-jamba' }));
      g.append(elSvg('rect', { x: u(x0), y: u(y1 - j), width: u(x1 - x0), height: u(j), class: 'pl-puerta-jamba' }));
    }
  }

  for (const hj of geo.hojas) {
    if (hj.tipo !== 'abatible' || !hj.dibujarArco) continue;
    const [bx, by] = hj.bisagra;
    const [ax, ay] = hj.abierto;
    const [cx, cy] = hj.cerrado;
    const dArco = `M ${u(cx)} ${u(cy)} A ${u(hj.len)} ${u(hj.len)} 0 0 ${hj.sweepSvg} ${u(ax)} ${u(ay)}`;
    g.append(elSvg('path', { d: dArco, class: 'pl-puerta-arco' }));
    g.append(elSvg('line', { x1: u(bx), y1: u(by), x2: u(ax), y2: u(ay), class: 'pl-puerta-hoja' }));
  }

  return g;
}

/** Construye las capas base arquitectónicas dentro de un grupo SVG en unidades cm (100 u/m). */
export function construirCapasPlano(piso, {
  miniatura = false,
  conMuebles = false,
  conCotas = !miniatura,
  conEtiquetas = !miniatura,
  conFalsosTechos = !miniatura,
} = {}) {
  const raiz = elSvg('g', { class: 'pl-capas' });

  // 1. Suelos de estancias
  const capaSuelos = elSvg('g', { class: 'pl-capa-suelos' });
  for (const e of piso.datos.espacios) {
    const cls = ['pl-espacio', e.exterior ? 'pl-espacio--exterior' : '', e.suelo === 'gres' ? 'pl-espacio--humedo' : ''].filter(Boolean).join(' ');
    capaSuelos.append(elSvg('polygon', {
      points: puntosSvg(e.poligono),
      class: cls,
      'data-espacio': e.id,
    }));
  }
  raiz.append(capaSuelos);

  // 2. Equipamiento fijo
  const capaEq = elSvg('g', { class: 'pl-capa-equipamiento' });
  const ordenEq = ['losa', 'encimera', 'muebleBajo', 'horno', 'huecoAparato', 'columna', 'platoDucha', 'lavabo', 'inodoro', 'armarioEmpotrado', 'placa', 'fregadero', 'grifo', 'columnaDucha', 'cuadroInstalaciones', 'muebleAlto', 'frente', 'espejo', 'murete', 'barandilla'];
  const eqOrdenado = [...piso.datos.equipamiento].sort((a, b) => (ordenEq.indexOf(a.tipo) - ordenEq.indexOf(b.tipo)));
  for (const q of eqOrdenado) {
    if (miniatura && (q.tipo === 'muebleBajo' || q.tipo === 'muebleAlto' || q.tipo === 'frente' || q.tipo === 'espejo' || q.tipo === 'grifo' || q.tipo === 'columnaDucha')) continue;
    capaEq.append(dibujarEquipamientoSvg(q, { simplificado: miniatura }));
  }
  raiz.append(capaEq);

  // 3. Mobiliario (conmutable)
  const capaMuebles = elSvg('g', { class: 'pl-capa-muebles', style: conMuebles ? '' : 'display:none' });
  if (!miniatura) {
    const mueblesOrd = [...piso.datos.muebles].sort((a, b) => (a.tipo === 'alfombra' ? -1 : b.tipo === 'alfombra' ? 1 : 0));
    for (const m of mueblesOrd) capaMuebles.append(dibujarMuebleSvg(m));
  }
  raiz.append(capaMuebles);

  // 4. Falsos techos (discontinua)
  const capaTechos = elSvg('g', { class: 'pl-capa-falsos-techos' });
  if (conFalsosTechos) {
    for (const ft of piso.falsosTechos) {
      if (piso.espacio.get(ft.espacio)?.parteDe) continue;
      capaTechos.append(elSvg('polygon', {
        points: puntosSvg(ft.poligono),
        class: 'pl-falso-techo',
        'data-espacio': ft.espacio,
      }));
    }
  }
  raiz.append(capaTechos);

  // 5. Muros cortados y pilares
  const capaMuros = elSvg('g', { class: 'pl-capa-muros' });
  for (const s of solidosEnCorte(piso)) {
    const [x0, y0, x1, y1] = s.caja;
    capaMuros.append(elSvg('rect', {
      x: u(x0), y: u(y0), width: u(x1 - x0), height: u(y1 - y0),
      class: `pl-muro pl-muro--${s.tipo}`,
      'data-muro': s.muro,
      'data-tipo': s.tipo,
    }));
  }
  raiz.append(capaMuros);

  // 6. Huecos: carpintería, vidrios y arcos de apertura
  const capaHuecos = elSvg('g', { class: 'pl-capa-huecos' });
  for (const h of piso.datos.huecos) {
    capaHuecos.append(dibujarHuecoSvg(piso, h, { simplificado: miniatura }));
  }
  raiz.append(capaHuecos);

  // 7. Cotas interiores por estancia (ancho y largo, alejadas de la etiqueta)
  const capaCotas = elSvg('g', { class: 'pl-capa-cotas' });
  if (conCotas) {
    for (const e of piso.datos.espacios) {
      if (e.parteDe) continue;
      const ptRef = puntoEtiquetaEspacio(piso, e);
      const cotas = cotasInterioresEspacio(e, ptRef);
      const ge = elSvg('g', { class: 'pl-cotas-espacio', 'data-espacio': e.id });
      for (const c of [cotas.horizontal, cotas.vertical]) {
        if (c.metros < 0.7) continue;
        const [x0, y0] = c.p0, [x1, y1] = c.p1;
        const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
        ge.append(elSvg('line', { x1: u(x0), y1: u(y0), x2: u(x1), y2: u(y1), class: 'pl-cota-linea' }));
        const tk = 0.055;
        ge.append(elSvg('line', { x1: u(x0 - tk), y1: u(y0 + tk), x2: u(x0 + tk), y2: u(y0 - tk), class: 'pl-cota-remate' }));
        ge.append(elSvg('line', { x1: u(x1 - tk), y1: u(y1 + tk), x2: u(x1 + tk), y2: u(y1 - tk), class: 'pl-cota-remate' }));
        const yOffH = c.ladoTexto > 0 ? 0.16 : -0.065;
        const yOffV = c.ladoTexto > 0 ? 0.12 : -0.09;
        const txt = elSvg('text', {
          x: u(mx),
          y: u(c.eje === 'x' ? my + yOffH : my),
          class: 'pl-cota-texto',
          'text-anchor': 'middle',
          'dominant-baseline': c.eje === 'x' ? 'auto' : 'central',
          transform: c.eje === 'y' ? `rotate(-90 ${u(mx)} ${u(my)}) translate(0 ${u(yOffV)})` : null,
        }, num(c.metros, 2));
        ge.append(txt);
      }
      capaCotas.append(ge);
    }
  }
  raiz.append(capaCotas);

  // 8. Nombres y superficies de estancias
  const capaEtiquetas = elSvg('g', { class: 'pl-capa-etiquetas' });
  if (conEtiquetas) {
    for (const e of piso.datos.espacios) {
      const area = piso.superficie(e.id);
      if (e.parteDe || area < 1.0) continue;
      const pt = puntoEtiquetaEspacio(piso, e);
      const cotas = cotasInterioresEspacio(e);
      const lineas = lineasNombre(e.nombre, cotas.ancho);
      const gE = elSvg('g', {
        class: 'pl-etiqueta',
        'data-espacio': e.id,
        'data-cx': u(pt.x),
        'data-cy': u(pt.y),
        transform: `translate(${u(pt.x)} ${u(pt.y)})`,
      });
      const compacto = cotas.ancho < 1.55 || cotas.largo < 1.25;
      const tamNombre = compacto ? 17.5 : 21;
      const tamArea = compacto ? 15.5 : 18;
      const inter = tamNombre * 1.18;
      const totalH = lineas.length * inter + tamArea * 1.15;
      let yCur = -totalH / 2 + tamNombre * 0.78;
      for (const lin of lineas) {
        gE.append(elSvg('text', {
          x: 0, y: f(yCur),
          class: 'pl-etiqueta-nombre',
          'font-size': f(tamNombre),
          'text-anchor': 'middle',
        }, lin));
        yCur += inter;
      }
      gE.append(elSvg('text', {
        x: 0, y: f(yCur + 2),
        class: 'pl-etiqueta-area',
        'font-size': f(tamArea),
        'text-anchor': 'middle',
      }, `${num(area, 2)} m²`));
      capaEtiquetas.append(gE);
    }
  }
  raiz.append(capaEtiquetas);

  return { raiz, capaMuebles, capaSuelos, capaMuros, capaEtiquetas, capaCotas };
}

/** Genera un SVG autónomo en miniatura del plano arquitectónico para la portada. */
export function crearMiniaturaPlano(piso, { ariaLabel = '' } = {}) {
  const [minX, minY, maxX, maxY] = cajaPiso(piso);
  const pad = 0.55;
  const vb = `${u(minX - pad)} ${u(minY - pad)} ${u(maxX - minX + pad * 2)} ${u(maxY - minY + pad * 2)}`;
  const svg = elSvg('svg', {
    viewBox: vb,
    class: 'pl-miniatura',
    role: 'img',
    'aria-label': ariaLabel || piso.datos.proyecto.nombre,
  });
  const { raiz } = construirCapasPlano(piso, {
    miniatura: true,
    conMuebles: false,
    conCotas: false,
    conEtiquetas: false,
    conFalsosTechos: false,
  });
  svg.append(raiz);
  return svg;
}
