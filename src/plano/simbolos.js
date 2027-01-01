// Descripción única de símbolos arquitectónicos 2D (equipamiento fijo y mobiliario) en metros.
// Compartida entre el plano SVG en pantalla, el PDF a escala 1:50 y el DXF 1:1. Sin DOM.

import { aLocal, aPlano, planta, alBorde } from '../nucleo/piso.js';

export const ORDEN_EQUIPAMIENTO = [
  'losa', 'encimera', 'muebleBajo', 'horno', 'huecoAparato', 'columna',
  'banera', 'platoDucha', 'lavabo', 'inodoro', 'armarioEmpotrado', 'placa', 'fregadero',
  'grifo', 'columnaDucha', 'cuadroInstalaciones', 'muebleAlto', 'frente',
  'espejo', 'murete', 'barandilla',
];

const prioEq = (tipo) => {
  const idx = ORDEN_EQUIPAMIENTO.indexOf(tipo);
  return idx === -1 ? 99 : idx;
};

export const ordenarEquipamiento = (lista) =>
  [...lista].sort((a, b) => prioEq(a.tipo) - prioEq(b.tipo));

export const ordenarMuebles = (lista) =>
  [...lista].sort((a, b) => (a.tipo === 'alfombra' ? -1 : b.tipo === 'alfombra' ? 1 : 0));

const rect = (x, y, w, h, estilo, rx = 0) => ({ tipo: 'rect', x, y, w, h, rx, estilo });
const linea = (x1, y1, x2, y2, estilo) => ({ tipo: 'linea', x1, y1, x2, y2, estilo });
const circulo = (cx, cy, r, estilo) => ({ tipo: 'circulo', cx, cy, r, estilo });
const elipse = (cx, cy, rx, ry, estilo) => ({ tipo: 'elipse', cx, cy, rx, ry, estilo });

/**
 * Devuelve las primitivas geométricas (en metros, ejes del plano) de un elemento de equipamiento.
 */
export function trazosEquipamiento(q, { simplificado = false, omitirSecundarios = false } = {}) {
  const [x0, y0, x1, y1] = q.caja;
  const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;

  if (omitirSecundarios && (q.tipo === 'frente' || q.tipo === 'espejo' || q.tipo === 'muebleBajo')) {
    return [];
  }
  if (q.tipo === 'frente' || q.tipo === 'espejo') return [rect(x0, y0, w, h, 'lineaFina')];
  if (q.tipo === 'losa') return [rect(x0, y0, w, h, 'losa')];
  if (q.tipo === 'murete') return [rect(x0, y0, w, h, 'murete')];
  if (q.tipo === 'encimera') return [rect(x0, y0, w, h, 'encimera')];
  if (q.tipo === 'muebleBajo') return simplificado ? [] : [rect(x0, y0, w, h, 'moduloBajo')];
  if (q.tipo === 'muebleAlto') return simplificado ? [] : [rect(x0, y0, w, h, 'muebleAlto')];
  if (q.tipo === 'horno') return [rect(x0, y0, w, h, 'moduloBajo')];
  if (q.tipo === 'cuadroInstalaciones') return [rect(x0, y0, Math.max(w, 0.04), h, 'equipoContorno')];

  const r = Math.min(w, h);
  const carcasa = rect(x0, y0, w, h, 'equipoLleno', 0.02);
  const largo = w >= h;
  const eje = (a, b, d, estilo = 'equipoTrazo') => largo
    ? linea(x0 + w * a, cy + d, x0 + w * b, cy + d, estilo)
    : linea(cx + d, y0 + h * a, cx + d, y0 + h * b, estilo);
  if (q.tipo === 'banera') {
    const [x, y] = q.desague ?? [largo ? x0 + w * 0.16 : cx, largo ? cy : y0 + h * 0.16];
    return [rect(x0, y0, w, h, 'sanitario', 0.04),
      rect(x0 + 0.07, y0 + 0.07, w - 0.14, h - 0.14, 'equipoTrazo', r * 0.28),
      circulo(x, y, 0.026, 'equipoPunto')];
  }
  if (q.tipo === 'mampara') return q.tipoHoja === 'corredera'
    ? [eje(0, 0.54, -0.015), eje(0.46, 1, 0.015)] : [eje(0, 1, 0, 'barandillaVidrio')];
  if (q.tipo === 'barra') return [eje(0, 1, 0), eje(0, 0.08, r / 3), eje(0.92, 1, r / 3)];
  if (q.tipo === 'celosiaLamas' || q.tipo === 'toldo') {
    const n = q.tipo === 'toldo' ? 3 : 5;
    return [rect(x0, y0, w, h, 'equipoContorno'), ...Array.from({ length: n - 1 }, (_, i) =>
      eje(0, 1, r * ((i + 1) / n - 0.5), q.tipo === 'toldo' ? 'muebleAlto' : 'muebleTrazoSuave'))];
  }
  if (q.tipo === 'campana') return [rect(x0, y0, w, h, 'muebleAlto'),
    rect(x0 + w * 0.3, y0 + h * 0.3, w * 0.4, h * 0.4, 'muebleAlto')];
  if (q.tipo === 'lavadora' || q.tipo === 'climaExterior' || q.tipo === 'caldera') {
    const out = [carcasa, circulo(cx, cy, r * 0.36, 'equipoTrazo')];
    if (q.tipo === 'lavadora') out.push(circulo(cx, cy, r * 0.29, 'equipoTrazo'));
    else if (q.tipo === 'caldera') out.push(eje(0.38, 0.62, 0));
    else for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      out.push(linea(cx, cy, cx + r * 0.36 * Math.cos(a), cy + r * 0.36 * Math.sin(a), 'equipoTrazo'));
    }
    return out;
  }
  if (['torreHorno', 'lavavajillas', 'frigorifico'].includes(q.tipo)) {
    const out = [carcasa, frente(q, 0.06, 'equipoTrazo')];
    if (q.tipo === 'torreHorno') out.push(rect(x0 + w * 0.2, y0 + h * 0.2, w * 0.6, h * 0.6, 'equipoTrazo'));
    if (q.tipo === 'frigorifico') out.push(linea(x0, y0, x1, y1, 'muebleTrazoSuave'), linea(x0, y1, x1, y0, 'muebleTrazoSuave'));
    if (q.tipo === 'lavavajillas') for (const t of [-1, 0, 1]) out.push(eje(0.27, 0.73, t * r * 0.12));
    return out;
  }

  if (q.tipo === 'barandilla') {
    return [
      rect(x0, y0, w, h, 'barandilla'),
      w >= h ? linea(x0, cy, x1, cy, 'barandillaVidrio') : linea(cx, y0, cx, y1, 'barandillaVidrio'),
    ];
  }

  if (q.tipo === 'columna') {
    return [
      rect(x0, y0, w, h, 'equipoLleno'),
      linea(x0, y0, x1, y1, 'equipoTrazo'),
      linea(x1, y0, x0, y1, 'equipoTrazo'),
    ];
  }

  if (q.tipo === 'huecoAparato') {
    const out = [rect(x0 + 0.02, y0 + 0.02, w - 0.04, h - 0.04, 'huecoAparato')];
    if (!simplificado) out.push(linea(x0 + 0.04, y0 + 0.04, x1 - 0.04, y1 - 0.04, 'huecoAparato'));
    return out;
  }

  if (q.tipo === 'placa') {
    const out = [rect(x0, y0, w, h, 'equipoContorno', 0.02)];
    const rx1 = x0 + w * 0.28, rx2 = x0 + w * 0.72;
    const ry1 = y0 + h * 0.30, ry2 = y0 + h * 0.70;
    const rG = Math.min(w, h) * 0.17, rP = Math.min(w, h) * 0.13;
    for (const [px, py, r] of [[rx1, ry1, rG], [rx2, ry1, rP], [rx1, ry2, rP], [rx2, ry2, rG]]) {
      out.push(circulo(px, py, r, 'equipoTrazo'));
      if (!simplificado) out.push(circulo(px, py, r * 0.3, 'equipoPunto'));
    }
    return out;
  }

  if (q.tipo === 'fregadero') {
    const ins = 0.04;
    return [
      rect(x0, y0, w, h, 'sanitario', 0.03),
      rect(x0 + ins, y0 + ins, Math.max(0.05, w - ins * 2), Math.max(0.05, h - ins * 2), 'equipoTrazo', 0.025),
      circulo(cx, cy, 0.026, 'equipoTrazo'),
    ];
  }

  if (q.tipo === 'grifo') {
    return [
      circulo(cx, y1 - 0.02, 0.02, 'equipoPunto'),
      linea(cx, y1 - 0.02, cx, y0 - 0.04, 'equipoContorno'),
    ];
  }

  if (q.tipo === 'lavabo') {
    const horiz = w >= h;
    const rx = horiz ? w * 0.34 : w * 0.30;
    const ry = horiz ? h * 0.30 : h * 0.34;
    const bx = q.frente === 'oeste' ? cx - w * 0.05 : q.frente === 'este' ? cx + w * 0.05 : cx;
    const by = q.frente === 'norte' ? cy - h * 0.05 : q.frente === 'sur' ? cy + h * 0.05 : cy;
    const gx1 = q.frente === 'oeste' ? x1 - 0.04 : q.frente === 'este' ? x0 + 0.04 : cx;
    const gy1 = q.frente === 'norte' ? y1 - 0.04 : q.frente === 'sur' ? y0 + 0.04 : cy;
    const gx2 = q.frente === 'oeste' ? bx + rx * 0.35 : q.frente === 'este' ? bx - rx * 0.35 : cx;
    const gy2 = q.frente === 'norte' ? by + ry * 0.35 : q.frente === 'sur' ? by - ry * 0.35 : cy;
    return [
      rect(x0, y0, w, h, 'sanitario'),
      elipse(bx, by, rx, ry, 'equipoTrazo'),
      circulo(bx, by, 0.022, 'equipoTrazo'),
      linea(gx1, gy1, gx2, gy2, 'equipoContorno'),
    ];
  }

  if (q.tipo === 'inodoro') {
    const fDir = q.frente ?? 'norte';
    const out = [];
    if (fDir === 'oeste' || fDir === 'este') {
      const cisW = Math.min(0.18, w * 0.28);
      const cisX = fDir === 'oeste' ? x1 - cisW : x0;
      const tazaX = fDir === 'oeste' ? x0 + (w - cisW) * 0.52 : x0 + cisW + (w - cisW) * 0.48;
      out.push(
        rect(cisX, y0 + 0.02, cisW, h - 0.04, 'sanitario', 0.02),
        elipse(tazaX, cy, (w - cisW) * 0.50, h * 0.44, 'sanitario'),
      );
      if (!simplificado) {
        out.push(elipse(tazaX + (fDir === 'oeste' ? -0.02 : 0.02), cy, (w - cisW) * 0.33, h * 0.28, 'equipoTrazo'));
      }
    } else {
      const cisH = Math.min(0.18, h * 0.28);
      const cisY = fDir === 'norte' ? y1 - cisH : y0;
      const tazaY = fDir === 'norte' ? y0 + (h - cisH) * 0.52 : y0 + cisH + (h - cisH) * 0.48;
      out.push(
        rect(x0 + 0.02, cisY, w - 0.04, cisH, 'sanitario', 0.02),
        elipse(cx, tazaY, w * 0.44, (h - cisH) * 0.50, 'sanitario'),
      );
      if (!simplificado) {
        out.push(elipse(cx, tazaY + (fDir === 'norte' ? -0.02 : 0.02), w * 0.28, (h - cisH) * 0.33, 'equipoTrazo'));
      }
    }
    return out;
  }

  if (q.tipo === 'platoDucha') {
    const ins = 0.04;
    const [dx, dy] = q.desague ?? [cx, cy];
    return [
      rect(x0, y0, w, h, 'sanitario'),
      rect(x0 + ins, y0 + ins, w - ins * 2, h - ins * 2, 'equipoTrazo', 0.02),
      linea(x0 + ins, y0 + ins, dx, dy, 'duchaPendiente'),
      linea(x1 - ins, y0 + ins, dx, dy, 'duchaPendiente'),
      linea(x1 - ins, y1 - ins, dx, dy, 'duchaPendiente'),
      linea(x0 + ins, y1 - ins, dx, dy, 'duchaPendiente'),
      circulo(dx, dy, 0.04, 'sanitario'),
      circulo(dx, dy, 0.015, 'equipoPunto'),
    ];
  }

  if (q.tipo === 'columnaDucha') {
    const px = q.frente === 'oeste' ? x1 - 0.07 : q.frente === 'este' ? x0 + 0.07 : cx;
    const py = q.frente === 'norte' ? y1 - 0.07 : q.frente === 'sur' ? y0 + 0.07 : cy;
    return [circulo(px, py, 0.05, 'equipoTrazo')];
  }

  if (q.tipo === 'armarioEmpotrado') {
    const out = [rect(x0, y0, w, h, 'armario')];
    if (q.apertura === 'corredera') {
      const n = q.hojas ?? 2;
      for (let i = 0; i < n; i++) out.push(frente(q, 0.025 + 0.035 * (i % 2), 'equipoTrazo', i / n, (i + 1) / n));
      return out;
    }
    if (w >= h) {
      out.push(linea(x0 + 0.06, cy, x1 - 0.06, cy, 'armarioBarra'));
      const hojas = q.hojas ?? 2;
      const fy = q.frente === 'norte' ? y0 : y1;
      const d = q.frente === 'norte' ? 0.09 : -0.09;
      for (let i = 1; i < hojas; i++) {
        const sx = x0 + (w * i) / hojas;
        out.push(linea(sx, fy, sx, fy + d, 'equipoTrazo'));
      }
    } else {
      out.push(linea(cx, y0 + 0.06, cx, y1 - 0.06, 'armarioBarra'));
    }
    return out;
  }

  return [rect(x0, y0, w, h, 'equipoTrazo')];
}

/**
 * Devuelve las primitivas geométricas (en metros, ejes del plano) de un mueble orientado según `frente`.
 */
export function trazosMueble(m) {
  const [x0, y0, x1, y1] = m.caja;
  const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const dir = m.frente ?? 'norte';

  if (m.tipo === 'taburete') return [elipse(cx, cy, w / 2, h / 2, 'muebleRelleno'), elipse(cx, cy, w * 0.38, h * 0.38, 'muebleTrazoSuave')];
  if (m.tipo === 'comoda') return [rect(x0, y0, w, h, 'muebleRelleno'), frente(m, 0.055, 'muebleTrazo'), frente(m, 0.024, 'muebleTrazo', 0.35, 0.65)];
  if (m.tipo === 'mesaAlta') return [rect(x0, y0, w, h, 'muebleRelleno', 0.04), circulo(cx, cy, 0.07, 'muebleTrazoSuave')];

  if (m.tipo === 'alfombra') {
    return [
      rect(x0, y0, w, h, 'alfombra', 0.02),
      rect(x0 + 0.07, y0 + 0.07, Math.max(0.05, w - 0.14), Math.max(0.05, h - 0.14), 'alfombraBorde'),
    ];
  }

  if (m.tipo === 'sofa') {
    const out = [rect(x0, y0, w, h, 'muebleRelleno', 0.05)];
    const resp = 0.18, brazo = 0.15;
    if (dir === 'este' || dir === 'oeste') {
      const rx = dir === 'este' ? x0 : x1 - resp;
      const sx0 = dir === 'este' ? x0 + resp : x0;
      const sx1 = dir === 'este' ? x1 : x1 - resp;
      out.push(
        rect(rx, y0, resp, h, 'muebleDetalle', 0.03),
        rect(sx0, y0, sx1 - sx0, brazo, 'muebleDetalle', 0.02),
        rect(sx0, y1 - brazo, sx1 - sx0, brazo, 'muebleDetalle', 0.02),
      );
      const plazas = Math.max(2, Math.round((h - brazo * 2) / 0.65));
      for (let i = 1; i < plazas; i++) {
        const py = y0 + brazo + ((h - brazo * 2) * i) / plazas;
        out.push(linea(sx0, py, sx1, py, 'muebleTrazo'));
      }
    } else {
      const ry = dir === 'sur' ? y0 : y1 - resp;
      const sy0 = dir === 'sur' ? y0 + resp : y0;
      const sy1 = dir === 'sur' ? y1 : y1 - resp;
      out.push(
        rect(x0, ry, w, resp, 'muebleDetalle', 0.03),
        rect(x0, sy0, brazo, sy1 - sy0, 'muebleDetalle', 0.02),
        rect(x1 - brazo, sy0, brazo, sy1 - sy0, 'muebleDetalle', 0.02),
      );
      const plazas = Math.max(2, Math.round((w - brazo * 2) / 0.65));
      for (let i = 1; i < plazas; i++) {
        const px = x0 + brazo + ((w - brazo * 2) * i) / plazas;
        out.push(linea(px, sy0, px, sy1, 'muebleTrazo'));
      }
    }
    return out;
  }

  if (m.tipo === 'cama') {
    const out = [rect(x0, y0, w, h, 'muebleRelleno', 0.03)];
    const cab = 0.08;
    if (dir === 'oeste' || dir === 'este') {
      const cabX = dir === 'oeste' ? x1 - cab : x0;
      out.push(rect(cabX, y0, cab, h, 'muebleCabecero'));
      const numAlm = h >= 1.15 ? 2 : 1;
      const almW = 0.34, almPad = 0.08;
      const almX = dir === 'oeste' ? x1 - cab - 0.06 - almW : x0 + cab + 0.06;
      const almH = (h - almPad * (numAlm + 1)) / numAlm;
      for (let i = 0; i < numAlm; i++) {
        out.push(rect(almX, y0 + almPad + i * (almH + almPad), almW, almH, 'muebleDetalle', 0.06));
      }
      const dobX = dir === 'oeste' ? x1 - w * 0.34 : x0 + w * 0.34;
      const d = dir === 'oeste' ? -0.10 : 0.10;
      out.push(
        linea(dobX, y0 + 0.02, dobX, y1 - 0.02, 'muebleTrazo'),
        linea(dobX + d, y0 + 0.02, dobX + d, y1 - 0.02, 'muebleTrazoSuave'),
      );
    } else {
      const cabY = dir === 'norte' ? y1 - cab : y0;
      out.push(rect(x0, cabY, w, cab, 'muebleCabecero'));
      const numAlm = w >= 1.15 ? 2 : 1;
      const almH = 0.34, almPad = 0.08;
      const almY = dir === 'norte' ? y1 - cab - 0.06 - almH : y0 + cab + 0.06;
      const almW = (w - almPad * (numAlm + 1)) / numAlm;
      for (let i = 0; i < numAlm; i++) {
        out.push(rect(x0 + almPad + i * (almW + almPad), almY, almW, almH, 'muebleDetalle', 0.06));
      }
      const dobY = dir === 'norte' ? y1 - h * 0.34 : y0 + h * 0.34;
      const d = dir === 'norte' ? -0.10 : 0.10;
      out.push(
        linea(x0 + 0.02, dobY, x1 - 0.02, dobY, 'muebleTrazo'),
        linea(x0 + 0.02, dobY + d, x1 - 0.02, dobY + d, 'muebleTrazoSuave'),
      );
    }
    return out;
  }

  if (m.tipo === 'silla' || m.tipo === 'sillaTerraza') {
    const r = 0.07;
    const resp = dir === 'este' ? rect(x0 + 0.02, y0 + 0.02, r, h - 0.04, 'muebleCabecero', 0.02)
      : dir === 'oeste' ? rect(x1 - 0.02 - r, y0 + 0.02, r, h - 0.04, 'muebleCabecero', 0.02)
        : dir === 'sur' ? rect(x0 + 0.02, y0 + 0.02, w - 0.04, r, 'muebleCabecero', 0.02)
          : rect(x0 + 0.02, y1 - 0.02 - r, w - 0.04, r, 'muebleCabecero', 0.02);
    return [rect(x0 + 0.02, y0 + 0.02, w - 0.04, h - 0.04, 'muebleRelleno', 0.05), resp];
  }

  if (m.tipo === 'mesaComedor' || m.tipo === 'mesaCentro' || m.tipo === 'mesaTerraza' || m.tipo === 'escritorio') {
    const out = [rect(x0, y0, w, h, 'muebleRelleno', m.tipo === 'mesaCentro' ? 0.06 : 0.02)];
    if (m.tipo === 'mesaTerraza') {
      out.push(circulo(cx, cy, Math.min(w, h) * 0.44, 'muebleTrazo'));
    } else if (m.tipo === 'escritorio') {
      if (dir === 'este' || dir === 'oeste') {
        const tx = dir === 'este' ? x1 - 0.24 : x0 + 0.06;
        out.push(rect(tx, cy - 0.22, 0.18, 0.44, 'muebleTrazoSuave', 0.02));
      } else {
        out.push(rect(cx - 0.22, y0 + 0.08, 0.44, 0.18, 'muebleTrazoSuave', 0.02));
      }
    }
    return out;
  }

  if (m.tipo === 'muebleTv') {
    const pG = 0.04;
    const tv = (dir === 'oeste' || dir === 'este')
      ? rect(dir === 'oeste' ? x1 - pG - 0.05 : x0 + 0.05, y0 + h * 0.16, pG, h * 0.68, 'muebleCabecero')
      : rect(x0 + w * 0.16, dir === 'norte' ? y1 - pG - 0.05 : y0 + 0.05, w * 0.68, pG, 'muebleCabecero');
    return [rect(x0, y0, w, h, 'muebleRelleno', 0.02), tv];
  }

  if (m.tipo === 'planta') {
    const r = Math.min(w, h) * 0.46;
    const out = [circulo(cx, cy, r, 'planta')];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      out.push(linea(cx, cy, cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.85, 'plantaHoja'));
    }
    out.push(circulo(cx, cy, r * 0.25, 'muebleDetalle'));
    return out;
  }

  if (m.tipo === 'armario') {
    return [
      rect(x0, y0, w, h, 'armario'),
      linea(x0, y0, x1, y1, 'muebleTrazoSuave'),
      linea(x1, y0, x0, y1, 'muebleTrazoSuave'),
    ];
  }

  if (m.tipo === 'mesilla') {
    return [
      rect(x0, y0, w, h, 'muebleRelleno', 0.02),
      circulo(cx, cy, Math.min(w, h) * 0.22, 'muebleTrazoSuave'),
    ];
  }

  return [rect(x0, y0, w, h, 'muebleRelleno')];
}

function frente({ caja: [x, y, u, v], frente }, d, estilo, a = 0, b = 1) {
  const xx = frente === 'oeste' ? x + d : u - d, yy = frente === 'norte' ? y + d : v - d;
  return frente === 'este' || frente === 'oeste'
    ? linea(xx, y + a * (v - y), xx, y + b * (v - y), estilo)
    : linea(x + a * (u - x), yy, x + b * (u - x), yy, estilo);
}

// Ejes locales de la carpintería. En la esquina solo una ventana dibuja el montante común.
export function carpinteria(piso, { hueco: h, horizontal, cx, cy, grosor, hojas }) {
  if (!h.giro && !h.esquina && !hojas.some(o => o.tipo === 'corredera' || o.travesano)) return null;
  const [x, y, u, v] = h.caja, a = horizontal ? x : y, b = horizontal ? u : v;
  const punto = (t, d) => horizontal ? [t, cy + d] : [cx + d, t];
  const trazo = (t, d, s, e, estilo = 'equipoTrazo') => linea(...punto(t, d), ...punto(s, e), estilo);
  const r = grosor / 2;
  if (h.tipo === 'paso') return [trazo(a, -r, b, -r, 'muebleAlto'), trazo(a, r, b, r, 'muebleAlto')];
  if (h.tipo === 'puerta') return [a, b].map(t => trazo(t, -r, t, r));
  const l = [trazo(a, -r, b, -r, 'muebleTrazoSuave'), trazo(a, r, b, r, 'muebleTrazoSuave')];
  const otra = piso.hueco.get(h.esquina);
  const distancia = t => alBorde(planta(otra), ...aPlano(h, punto(t, 0))).d;
  const esquina = otra && (distancia(a) < distancia(b) ? a : b);
  // Los huecos se tocan por el borde, pero los vidrios se unen en el cruce de sus ejes.
  let cruce = esquina;
  if (otra) {
    const [x0, y0, x1, y1] = otra.caja;
    const eje = x1 - x0 > y1 - y0 ? [[x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2]]
      : [[(x0 + x1) / 2, y0], [(x0 + x1) / 2, y1]];
    const [p, q] = eje.map(t => aLocal(h, aPlano(otra, t)));
    const k = horizontal ? 0 : 1, delta = q[1 - k] - p[1 - k];
    if (Math.abs(delta) > 1e-6) cruce = p[k] + (q[k] - p[k]) * ((horizontal ? cy : cx) - p[1 - k]) / delta;
  }
  const montantes = new Set([a, b]);
  for (const o of hojas.length ? hojas : [{ a, b }]) {
    const d = o.offset ?? 0, s = Math.min(r / 3, o.tipo === 'corredera' ? 0.014 : 0.024);
    const inicio = esquina === a && o === hojas[0] ? cruce : o.a;
    const fin = esquina === b && o === hojas.at(-1) ? cruce : o.b;
    l.push(trazo(inicio, d - s, fin, d - s), trazo(inicio, d + s, fin, d + s));
    if (o.travesano) l.push(trazo(o.a, d, o.b, d, 'muebleAlto'));
    if (o.tipo === 'corredera') {
      const dir = (o.a + o.b) < a + b ? 1 : -1, m = (o.a + o.b) / 2;
      const punta = m + dir * 0.12, base = d + Math.sign(d) * Math.min(r / 2, 0.07);
      l.push(trazo(m - dir * 0.12, base, punta, base));
      for (const k of [-1, 1]) l.push(trazo(punta, base, punta - dir * 0.05, base + k * 0.03));
    } else {
      if (inicio !== cruce) montantes.add(inicio);
      if (fin !== cruce) montantes.add(fin);
    }
  }
  for (const t of montantes) {
    if (t !== esquina) l.push(trazo(t, -r, t, r));
    else if (h.id < otra.id) {
      const [px, py] = punto(cruce, 0);
      l.push(rect(px - 0.04, py - 0.04, 0.08, 0.08, 'equipoLleno'));
    }
  }
  return l;
}
