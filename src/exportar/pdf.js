// Exportador PDF 1.4 vectorial A3 apaisado (420 × 297 mm) a escala exacta 1:50 (1 m = 20 mm).
// Tipografía TrueType incrustada (Hanken Grotesk + IBM Plex Mono) con tildes y m².
// Síncrono, sin DOM, sin peticiones externas, sin autor ni datos personales.
import { num } from '../nucleo/piso.js';
import textosExp from '../i18n/es/exportar.js';
import {
  cajaPiso,
  solidosEnCorte,
  geometriaHueco,
  cotasInterioresEspacio,
  cotasExteriores,
  resumenAlturas,
} from '../plano/geometria.js';
import { puntoEtiquetaEspacio } from '../plano/dibujo.js';
import { FUENTES_PDF } from './fuentes-pdf.js';

export const PT_POR_MM = 72 / 25.4;
export const A3_ANCHO_MM = 420;
export const A3_ALTO_MM = 297;
export const ESCALA_DENOM = 50; // 1:50 → 1 m = 20 mm exactos en papel
export const MM_POR_METRO = 1000 / ESCALA_DENOM; // 20 mm
export const PT_POR_METRO = MM_POR_METRO * PT_POR_MM; // 56.69291338582677 pt

const t = (clave, datos = {}) =>
  (textosExp[clave] ?? clave).replace(/\{(\w+)\}/g, (_, k) => datos[k] ?? `{${k}}`);

// Tabla inversa Unicode → byte WinAnsi (CP1252)
const UNI_A_WINANSI = new Map([
  [0x20AC, 0x80], [0x201A, 0x82], [0x0192, 0x83], [0x201E, 0x84], [0x2026, 0x85],
  [0x2020, 0x86], [0x2021, 0x87], [0x02C6, 0x88], [0x2030, 0x89], [0x0160, 0x8A],
  [0x2039, 0x8B], [0x0152, 0x8C], [0x017D, 0x8E], [0x2018, 0x91], [0x2019, 0x92],
  [0x201C, 0x93], [0x201D, 0x94], [0x2022, 0x95], [0x2013, 0x96], [0x2014, 0x97],
  [0x02DC, 0x98], [0x2122, 0x99], [0x0161, 0x9A], [0x203A, 0x9B], [0x0153, 0x9C],
  [0x017E, 0x9E], [0x0178, 0x9F],
  // Símbolos comunes mapeados a equivalentes WinAnsi limpios
  [0x2212, 0x2D], // signo menos → '-'
  [0x2248, 0x7E], // ≈ → '~'
]);

function codigoWinAnsi(cp) {
  if (cp >= 0x20 && cp <= 0x7E) return cp;
  if (cp >= 0xA0 && cp <= 0xFF) return cp;
  return UNI_A_WINANSI.get(cp) ?? 0x3F; // '?'
}

/** Codifica texto Unicode en cadena hexadecimal UTF-16BE con BOM para metadatos /Info. */
function pdfTextoInfo(str) {
  let hex = 'FEFF';
  for (const ch of String(str ?? '')) {
    const cp = ch.codePointAt(0);
    if (cp <= 0xFFFF) {
      hex += cp.toString(16).toUpperCase().padStart(4, '0');
    } else {
      const v = cp - 0x10000;
      const hi = 0xD800 + (v >> 10);
      const lo = 0xDC00 + (v & 0x3FF);
      hex += hi.toString(16).toUpperCase().padStart(4, '0') + lo.toString(16).toUpperCase().padStart(4, '0');
    }
  }
  return `<${hex}>`;
}

/** Codifica texto JS como cadena PDF literal en WinAnsi (octal seguro para bytes >= 128). */
function pdfTexto(str) {
  let out = '(';
  for (const ch of String(str ?? '')) {
    const b = codigoWinAnsi(ch.codePointAt(0));
    if (b === 0x28 || b === 0x29 || b === 0x5C) out += '\\' + String.fromCharCode(b);
    else if (b >= 0x20 && b <= 0x7E) out += String.fromCharCode(b);
    else out += '\\' + b.toString(8).padStart(3, '0');
  }
  return out + ')';
}

/** Ancho exacto de una cadena en mm usando la tabla de métricas de la fuente incrustada. */
function anchoTextoMm(str, claveFuente, tamPt) {
  const f = FUENTES_PDF[claveFuente];
  let suma = 0;
  for (const ch of String(str ?? '')) {
    const b = codigoWinAnsi(ch.codePointAt(0));
    const idx = b - 32;
    suma += idx >= 0 && idx < f.anchos.length ? f.anchos[idx] : 500;
  }
  return ((suma / 1000) * tamPt) / PT_POR_MM;
}

/** Parte texto en líneas que caben en `maxAnchoMm`. */
function envolverTexto(str, claveFuente, tamPt, maxAnchoMm) {
  const palabras = String(str ?? '').trim().split(/\s+/).filter(Boolean);
  if (!palabras.length) return [];
  const lineas = [];
  let actual = palabras[0];
  for (let i = 1; i < palabras.length; i++) {
    const prueba = `${actual} ${palabras[i]}`;
    if (anchoTextoMm(prueba, claveFuente, tamPt) <= maxAnchoMm) {
      actual = prueba;
    } else {
      lineas.push(actual);
      actual = palabras[i];
    }
  }
  lineas.push(actual);
  return lineas;
}

function decodificarBase64(b64) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const r = (v) => Number(v.toFixed(4));
const rgb = (hex) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return `${r(((n >> 16) & 255) / 255)} ${r(((n >> 8) & 255) / 255)} ${r((n & 255) / 255)}`;
};

/**
 * Lienzo vectorial de una página A3 apaisada en milímetros desde la esquina superior izquierda
 * (x crece a la derecha, y crece hacia abajo). Convierte exactamente a puntos PDF (origen abajo-izquierda).
 */
class HojaPdf {
  constructor() {
    this.ops = [];
    this.altoMm = A3_ALTO_MM;
  }
  px(xMm) { return r(xMm * PT_POR_MM); }
  py(yMm) { return r((this.altoMm - yMm) * PT_POR_MM); }

  guardar() { this.ops.push('q'); }
  restaurar() { this.ops.push('Q'); }
  colorTrazo(hex) { this.ops.push(`${rgb(hex)} RG`); }
  colorRelleno(hex) { this.ops.push(`${rgb(hex)} rg`); }
  grosor(mm) { this.ops.push(`${r(mm * PT_POR_MM)} w`); }
  discontinua(patronMm = []) {
    if (!patronMm.length) this.ops.push('[] 0 d');
    else this.ops.push(`[${patronMm.map((v) => r(v * PT_POR_MM)).join(' ')}] 0 d`);
  }

  linea(x0, y0, x1, y1) {
    this.ops.push(`${this.px(x0)} ${this.py(y0)} m ${this.px(x1)} ${this.py(y1)} l S`);
  }

  rect(x, y, w, h, modo = 'S') {
    // En PDF el rectángulo parte de la esquina inferior izquierda (x, y + h en coords top-down)
    this.ops.push(`${this.px(x)} ${this.py(y + h)} ${r(w * PT_POR_MM)} ${r(h * PT_POR_MM)} re ${modo}`);
  }

  poligono(ptsMm, modo = 'S') {
    if (!ptsMm.length) return;
    const cmds = [`${this.px(ptsMm[0][0])} ${this.py(ptsMm[0][1])} m`];
    for (let i = 1; i < ptsMm.length; i++) cmds.push(`${this.px(ptsMm[i][0])} ${this.py(ptsMm[i][1])} l`);
    cmds.push('h', modo);
    this.ops.push(cmds.join(' '));
  }

  circulo(cx, cy, radMm, modo = 'S') {
    const k = 0.5522847498 * radMm;
    const x = cx, y = cy, a = radMm;
    const p = (mx, my) => `${this.px(mx)} ${this.py(my)}`;
    this.ops.push(
      `${p(x + a, y)} m `
      + `${p(x + a, y + k)} ${p(x + k, y + a)} ${p(x, y + a)} c `
      + `${p(x - k, y + a)} ${p(x - a, y + k)} ${p(x - a, y)} c `
      + `${p(x - a, y - k)} ${p(x - k, y - a)} ${p(x, y - a)} c `
      + `${p(x + k, y - a)} ${p(x + a, y - k)} ${p(x + a, y)} c ${modo}`
    );
  }

  elipse(cx, cy, rx, ry, modo = 'S') {
    const kx = 0.5522847498 * rx, ky = 0.5522847498 * ry;
    const p = (mx, my) => `${this.px(mx)} ${this.py(my)}`;
    this.ops.push(
      `${p(cx + rx, cy)} m `
      + `${p(cx + rx, cy + ky)} ${p(cx + kx, cy + ry)} ${p(cx, cy + ry)} c `
      + `${p(cx - kx, cy + ry)} ${p(cx - rx, cy + ky)} ${p(cx - rx, cy)} c `
      + `${p(cx - rx, cy - ky)} ${p(cx - kx, cy - ry)} ${p(cx, cy - ry)} c `
      + `${p(cx + kx, cy - ry)} ${p(cx + rx, cy - ky)} ${p(cx + rx, cy)} c ${modo}`
    );
  }

  /** Arco poligonal suave (24 pasos por 90°) en coords top-down mm. */
  arco(cx, cy, radMm, angIni, angFin) {
    const pasos = 24;
    let delta = angFin - angIni;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    const cmds = [];
    for (let i = 0; i <= pasos; i++) {
      const a = angIni + (delta * i) / pasos;
      const mx = cx + Math.cos(a) * radMm;
      const my = cy + Math.sin(a) * radMm;
      cmds.push(`${this.px(mx)} ${this.py(my)} ${i === 0 ? 'm' : 'l'}`);
    }
    cmds.push('S');
    this.ops.push(cmds.join(' '));
  }

  texto(str, xMm, yMm, {
    fuente = 'regular',
    tam = 8.5,
    color = '#1f1d1b',
    alinear = 'izq', // 'izq' | 'centro' | 'der'
    rot90 = false,
  } = {}) {
    const ref = fuente === 'negrita' ? '/F2' : fuente === 'mono' ? '/F3' : '/F1';
    const wMm = anchoTextoMm(str, fuente, tam);
    let dx = 0;
    if (alinear === 'centro') dx = -wMm / 2;
    else if (alinear === 'der') dx = -wMm;

    this.colorRelleno(color);
    if (!rot90) {
      this.ops.push(`BT ${ref} ${r(tam)} Tf 1 0 0 1 ${this.px(xMm + dx)} ${this.py(yMm)} Tm ${pdfTexto(str)} Tj ET`);
    } else {
      // Rotado +90° (leído de abajo hacia arriba)
      const px = this.px(xMm);
      const py = this.py(yMm - dx);
      this.ops.push(`BT ${ref} ${r(tam)} Tf 0 1 -1 0 ${px} ${py} Tm ${pdfTexto(str)} Tj ET`);
    }
  }

  contenido() {
    return this.ops.join('\n') + '\n';
  }
}

/** Dibuja el plano arquitectónico en `hoja` a escala EXACTA 1:50 (1 m = 20 mm). */
function dibujarPlantaEnPdf(hoja, piso, { origX, origY, muebles, medidas }) {
  const mx = (x) => origX + x * MM_POR_METRO;
  const my = (y) => origY + y * MM_POR_METRO;
  const mm = (v) => v * MM_POR_METRO;

  // 1. Suelos de estancias
  for (const e of piso.datos.espacios) {
    hoja.colorRelleno(e.exterior ? '#f2f0ea' : e.suelo === 'gres' ? '#f7f6f2' : '#ffffff');
    hoja.poligono(e.poligono.map(([x, y]) => [mx(x), my(y)]), 'f');
  }

  // 2. Equipamiento fijo con símbolos reconocibles
  hoja.guardar();
  for (const q of [...piso.datos.equipamiento].sort((a, b) => (b.tipo === 'losa') - (a.tipo === 'losa'))) {
    const [x0, y0, x1, y1] = q.caja;
    const x = mx(x0), y = my(y0), w = mm(x1 - x0), h = mm(y1 - y0);
    const cx = x + w / 2, cy = y + h / 2;
    if (q.tipo === 'frente' || q.tipo === 'espejo' || q.tipo === 'muebleBajo') continue;

    hoja.discontinua([]);
    hoja.grosor(0.18);
    hoja.colorTrazo('#66615b');
    hoja.colorRelleno('#ffffff');

    if (q.tipo === 'losa') {
      hoja.colorRelleno('#efede7');
      hoja.colorTrazo('#b8b2a8');
      hoja.rect(x, y, w, h, 'B');
    } else if (q.tipo === 'murete') {
      hoja.colorRelleno('#9e9890');
      hoja.colorTrazo('#3a3632');
      hoja.rect(x, y, w, h, 'B');
    } else if (q.tipo === 'barandilla') {
      hoja.colorRelleno('#e8e5de');
      hoja.colorTrazo('#524d47');
      hoja.rect(x, y, w, h, 'B');
    } else if (q.tipo === 'encimera') {
      hoja.colorRelleno('#faf9f6');
      hoja.colorTrazo('#524d47');
      hoja.grosor(0.24);
      hoja.rect(x, y, w, h, 'B');
    } else if (q.tipo === 'muebleAlto') {
      hoja.colorTrazo('#9a948b');
      hoja.grosor(0.14);
      hoja.discontinua([1.2, 0.9]);
      hoja.rect(x, y, w, h, 'S');
    } else if (q.tipo === 'columna') {
      hoja.colorRelleno('#ebe8e1');
      hoja.colorTrazo('#524d47');
      hoja.rect(x, y, w, h, 'B');
      hoja.grosor(0.14);
      hoja.linea(x, y, x + w, y + h);
      hoja.linea(x + w, y, x, y + h);
    } else if (q.tipo === 'huecoAparato') {
      hoja.discontinua([1.0, 0.8]);
      hoja.rect(x + 0.4, y + 0.4, w - 0.8, h - 0.8, 'S');
    } else if (q.tipo === 'placa') {
      hoja.rect(x, y, w, h, 'B');
      const rG = Math.min(w, h) * 0.17, rP = Math.min(w, h) * 0.13;
      hoja.circulo(x + w * 0.28, y + h * 0.30, rG, 'S');
      hoja.circulo(x + w * 0.72, y + h * 0.30, rP, 'S');
      hoja.circulo(x + w * 0.28, y + h * 0.70, rP, 'S');
      hoja.circulo(x + w * 0.72, y + h * 0.70, rG, 'S');
    } else if (q.tipo === 'fregadero') {
      hoja.rect(x, y, w, h, 'B');
      hoja.rect(x + 0.8, y + 0.8, Math.max(1, w - 1.6), Math.max(1, h - 1.6), 'S');
      hoja.circulo(cx, cy, 0.55, 'S');
    } else if (q.tipo === 'grifo') {
      hoja.colorRelleno('#524d47');
      hoja.circulo(cx, y + h - 0.4, 0.4, 'f');
      hoja.linea(cx, y + h - 0.4, cx, y - 0.8);
    } else if (q.tipo === 'lavabo') {
      hoja.rect(x, y, w, h, 'B');
      hoja.elipse(cx, cy, w * 0.32, h * 0.32, 'S');
      hoja.circulo(cx, cy, 0.45, 'S');
    } else if (q.tipo === 'inodoro') {
      const fDir = q.frente ?? 'norte';
      if (fDir === 'oeste' || fDir === 'este') {
        const cisW = Math.min(3.6, w * 0.28);
        const cisX = fDir === 'oeste' ? x + w - cisW : x;
        const tX = fDir === 'oeste' ? x + (w - cisW) * 0.52 : x + cisW + (w - cisW) * 0.48;
        hoja.rect(cisX, y + 0.4, cisW, h - 0.8, 'B');
        hoja.elipse(tX, cy, (w - cisW) * 0.48, h * 0.44, 'B');
      } else {
        const cisH = Math.min(3.6, h * 0.28);
        const cisY = fDir === 'norte' ? y + h - cisH : y;
        const tY = fDir === 'norte' ? y + (h - cisH) * 0.52 : y + cisH + (h - cisH) * 0.48;
        hoja.rect(x + 0.4, cisY, w - 0.8, cisH, 'B');
        hoja.elipse(cx, tY, w * 0.44, (h - cisH) * 0.48, 'B');
      }
    } else if (q.tipo === 'platoDucha') {
      hoja.rect(x, y, w, h, 'B');
      const ins = 0.8;
      hoja.rect(x + ins, y + ins, w - ins * 2, h - ins * 2, 'S');
      const dx = q.desague === 'este' ? x + w - 4.0 : q.desague === 'oeste' ? x + 4.0 : cx;
      const dy = q.desague === 'sur' ? y + h - 4.0 : q.desague === 'norte' ? y + 4.0 : cy;
      hoja.colorTrazo('#b8b2a8');
      hoja.grosor(0.12);
      hoja.linea(x + ins, y + ins, dx, dy);
      hoja.linea(x + w - ins, y + ins, dx, dy);
      hoja.linea(x + w - ins, y + h - ins, dx, dy);
      hoja.linea(x + ins, y + h - ins, dx, dy);
      hoja.colorTrazo('#524d47');
      hoja.circulo(dx, dy, 0.8, 'B');
    } else if (q.tipo === 'armarioEmpotrado') {
      hoja.colorRelleno('#f4f2ec');
      hoja.rect(x, y, w, h, 'B');
      hoja.discontinua([1.2, 0.8]);
      if (w >= h) hoja.linea(x + 1.2, cy, x + w - 1.2, cy);
      else hoja.linea(cx, y + 1.2, cx, y + h - 1.2);
    } else if (q.tipo === 'cuadroInstalaciones') {
      hoja.rect(x, y, Math.max(w, 0.8), h, 'B');
    }
  }
  hoja.restaurar();

  // 3. Mobiliario (opcional)
  if (muebles) {
    hoja.guardar();
    const ord = [...piso.datos.muebles].sort((a, b) => (a.tipo === 'alfombra' ? -1 : b.tipo === 'alfombra' ? 1 : 0));
    for (const m of ord) {
      const [x0, y0, x1, y1] = m.caja;
      const x = mx(x0), y = my(y0), w = mm(x1 - x0), h = mm(y1 - y0);
      const cx = x + w / 2, cy = y + h / 2;
      const dir = m.frente ?? 'norte';
      hoja.discontinua([]);
      hoja.grosor(0.16);
      hoja.colorTrazo('#8a837a');
      hoja.colorRelleno('#f7f5f0');

      if (m.tipo === 'alfombra') {
        hoja.colorRelleno('#f3f0e8');
        hoja.colorTrazo('#c5bfb6');
        hoja.rect(x, y, w, h, 'B');
        hoja.discontinua([0.9, 0.7]);
        hoja.rect(x + 1.4, y + 1.4, Math.max(1, w - 2.8), Math.max(1, h - 2.8), 'S');
      } else if (m.tipo === 'planta') {
        const rad = Math.min(w, h) * 0.45;
        hoja.colorRelleno('#edf2eb');
        hoja.colorTrazo('#6b7d67');
        hoja.circulo(cx, cy, rad, 'B');
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          hoja.linea(cx, cy, cx + Math.cos(a) * rad * 0.82, cy + Math.sin(a) * rad * 0.82);
        }
      } else {
        hoja.rect(x, y, w, h, 'B');
        if (m.tipo === 'cama') {
          const cab = 1.6;
          if (dir === 'oeste' || dir === 'este') {
            const xC = dir === 'oeste' ? x + w - cab : x;
            hoja.colorRelleno('#8a837a');
            hoja.rect(xC, y, cab, h, 'f');
            const xDob = dir === 'oeste' ? x + w * 0.66 : x + w * 0.34;
            hoja.linea(xDob, y, xDob, y + h);
          } else {
            const yC = dir === 'norte' ? y + h - cab : y;
            hoja.colorRelleno('#8a837a');
            hoja.rect(x, yC, w, cab, 'f');
          }
        } else if (m.tipo === 'sofa') {
          const resp = 3.5;
          if (dir === 'este' || dir === 'oeste') {
            const xR = dir === 'este' ? x + resp : x + w - resp;
            hoja.linea(xR, y, xR, y + h);
          } else {
            const yR = dir === 'sur' ? y + resp : y + h - resp;
            hoja.linea(x, yR, x + w, yR);
          }
        } else if (m.tipo === 'armario') {
          hoja.linea(x, y, x + w, y + h);
          hoja.linea(x + w, y, x, y + h);
        }
      }
    }
    hoja.restaurar();
  }

  // 4. Falsos techos (discontinua)
  hoja.guardar();
  hoja.colorTrazo('#8c867e');
  hoja.grosor(0.22);
  hoja.discontinua([2.2, 1.4]);
  for (const ft of piso.falsosTechos) {
    if (piso.espacio.get(ft.espacio)?.parteDe) continue;
    hoja.poligono(ft.poligono.map(([x, y]) => [mx(x), my(y)]), 'S');
  }
  hoja.restaurar();

  // 5. Muros cortados y pilares (rellenos exactos a escala 1:50)
  hoja.guardar();
  for (const s of solidosEnCorte(piso)) {
    const [x0, y0, x1, y1] = s.caja;
    const fill = s.tipo === 'pilar' ? '#141210' : s.tipo === 'tabique' ? '#57524b' : '#2a2724';
    hoja.colorRelleno(fill);
    hoja.colorTrazo('#1f1d1b');
    hoja.grosor(0.14);
    hoja.rect(mx(x0), my(y0), mm(x1 - x0), mm(y1 - y0), 'B');
  }
  hoja.restaurar();

  // 6. Huecos: carpintería, vidrios y arcos de apertura de puertas
  hoja.guardar();
  for (const h of piso.datos.huecos) {
    const geo = geometriaHueco(piso, h);
    const [x0, y0, x1, y1] = h.caja;
    if (h.tipo === 'paso') {
      hoja.colorTrazo('#9c958c');
      hoja.grosor(0.16);
      hoja.discontinua([1.5, 1.1]);
      if (geo.horizontal) {
        hoja.linea(mx(x0), my(y0), mx(x1), my(y0));
        hoja.linea(mx(x0), my(y1), mx(x1), my(y1));
      } else {
        hoja.linea(mx(x0), my(y0), mx(x0), my(y1));
        hoja.linea(mx(x1), my(y0), mx(x1), my(y1));
      }
      continue;
    }

    hoja.discontinua([]);
    if (h.tipo === 'ventana' || h.tipo === 'balconera') {
      hoja.colorRelleno('#ffffff');
      hoja.colorTrazo('#524d47');
      hoja.grosor(0.16);
      hoja.rect(mx(x0), my(y0), mm(x1 - x0), mm(y1 - y0), 'B');
      const sep = Math.min(0.024, geo.grosor * 0.14);
      hoja.colorTrazo('#1f1d1b');
      hoja.grosor(0.16);
      if (geo.horizontal) {
        hoja.linea(mx(x0), my(geo.cy - sep), mx(x1), my(geo.cy - sep));
        hoja.linea(mx(x0), my(geo.cy + sep), mx(x1), my(geo.cy + sep));
      } else {
        hoja.linea(mx(geo.cx - sep), my(y0), mx(geo.cx - sep), my(y1));
        hoja.linea(mx(geo.cx + sep), my(y0), mx(geo.cx + sep), my(y1));
      }
    }

    for (const hj of geo.hojas) {
      if (hj.tipo !== 'abatible' || !hj.dibujarArco) continue;
      hoja.colorTrazo('#7a746c');
      hoja.grosor(0.16);
      hoja.discontinua([1.3, 1.0]);
      hoja.arco(mx(hj.bisagra[0]), my(hj.bisagra[1]), mm(hj.len), hj.angCerrado, hj.angAbierto);
      hoja.discontinua([]);
      hoja.colorTrazo('#2a2724');
      hoja.grosor(0.32);
      hoja.linea(mx(hj.bisagra[0]), my(hj.bisagra[1]), mx(hj.abierto[0]), my(hj.abierto[1]));
    }
  }
  hoja.restaurar();

  // 7. Cotas interiores por estancia (ancho y largo, alejadas de la etiqueta y del muro)
  hoja.guardar();
  const tk = 1.0;
  for (const e of piso.datos.espacios) {
    if (e.parteDe) continue;
    const ptRef = puntoEtiquetaEspacio(piso, e);
    const ci = cotasInterioresEspacio(e, ptRef);
    for (const c of [ci.horizontal, ci.vertical]) {
      if (c.metros < 0.7) continue;
      const x0 = mx(c.p0[0]), y0 = my(c.p0[1]);
      const x1 = mx(c.p1[0]), y1 = my(c.p1[1]);
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      hoja.colorTrazo('#948d84');
      hoja.grosor(0.14);
      hoja.linea(x0, y0, x1, y1);
      hoja.colorTrazo('#66615b');
      hoja.grosor(0.22);
      hoja.linea(x0 - tk, y0 + tk, x0 + tk, y0 - tk);
      hoja.linea(x1 - tk, y1 + tk, x1 + tk, y1 - tk);
      const txt = num(c.metros, 2);
      if (c.eje === 'x') {
        const tw = anchoTextoMm(txt, 'mono', 6.5) + 1.4;
        const haciaAbajo = c.ladoTexto > 0;
        const yCaja = haciaAbajo ? y0 + 0.6 : y0 - 3.3;
        const yTxt = haciaAbajo ? y0 + 2.8 : y0 - 1.1;
        hoja.colorRelleno('#ffffff');
        hoja.rect(cx - tw / 2, yCaja, tw, 2.7, 'f');
        hoja.texto(txt, cx, yTxt, { fuente: 'mono', tam: 6.5, color: '#4f4a44', alinear: 'centro' });
      } else {
        const tw = anchoTextoMm(txt, 'mono', 6.5) + 1.4;
        const haciaDer = c.ladoTexto > 0;
        const xCaja = haciaDer ? x0 + 0.7 : x0 - 3.4;
        const xTxt = haciaDer ? x0 + 2.9 : x0 - 1.2;
        hoja.colorRelleno('#ffffff');
        hoja.rect(xCaja, cy - tw / 2, 2.7, tw, 'f');
        hoja.texto(txt, xTxt, cy, { fuente: 'mono', tam: 6.5, color: '#4f4a44', alinear: 'centro', rot90: true });
      }
    }
  }
  hoja.restaurar();

  // 8. Cotas exteriores (ancho total, cadena de huecos norte y fondos)
  hoja.guardar();
  const ext = cotasExteriores(piso);
  const [emx0, emy0, emx1, emy1] = ext.envolventeMuros;
  const [, allMinY, , allMaxY] = ext.envolventeTotal;

  const dibujarCotaExtH = (a, b, yRef, yLinea) => {
    const xa = mx(a), xb = mx(b), yl = my(yLinea), yr = my(yRef);
    hoja.colorTrazo('#8c867e');
    hoja.grosor(0.14);
    hoja.linea(xa, yr - 1.2, xa, yl - 1.4);
    hoja.linea(xb, yr - 1.2, xb, yl - 1.4);
    hoja.linea(xa, yl, xb, yl);
    hoja.colorTrazo('#3a3632');
    hoja.grosor(0.24);
    hoja.linea(xa - tk, yl + tk, xa + tk, yl - tk);
    hoja.linea(xb - tk, yl + tk, xb + tk, yl - tk);
    hoja.texto(num(b - a, 2), (xa + xb) / 2, yl - 1.2, { fuente: 'mono', tam: 6.8, color: '#1f1d1b', alinear: 'centro' });
  };

  const dibujarCotaExtV = (a, b, xRef, xLinea) => {
    const ya = my(a), yb = my(b), xl = mx(xLinea), xr = mx(xRef);
    hoja.colorTrazo('#8c867e');
    hoja.grosor(0.14);
    hoja.linea(xr - 1.2, ya, xl - 1.4, ya);
    hoja.linea(xr - 1.2, yb, xl - 1.4, yb);
    hoja.linea(xl, ya, xl, yb);
    hoja.colorTrazo('#3a3632');
    hoja.grosor(0.24);
    hoja.linea(xl - tk, ya + tk, xl + tk, ya - tk);
    hoja.linea(xl - tk, yb + tk, xl + tk, yb - tk);
    hoja.texto(num(b - a, 2), xl - 1.3, (ya + yb) / 2, { fuente: 'mono', tam: 6.8, color: '#1f1d1b', alinear: 'centro', rot90: true });
  };

  const yCadena = allMinY - 0.55;
  const yTotalNorte = allMinY - 1.05;
  for (const [a, b] of ext.cadenaNorte) {
    if (b - a >= 0.25) dibujarCotaExtH(a, b, emy0, yCadena);
  }
  dibujarCotaExtH(emx0, emx1, emy0, yTotalNorte);
  dibujarCotaExtV(emy0, emy1, emx0, emx0 - 0.55);
  if (allMinY < emy0 - 0.1) {
    dibujarCotaExtV(allMinY, allMaxY, emx0, emx0 - 1.05);
  }
  hoja.restaurar();

  // 9. Rótulos de estancias (nombre + m² + altura si hay falso techo)
  for (const e of piso.datos.espacios) {
    const area = piso.superficie(e.id);
    if (e.parteDe || area < 1.0) continue;
    const pt = puntoEtiquetaEspacio(piso, e);
    const ci = cotasInterioresEspacio(e);
    const compacto = ci.ancho < 1.55 || ci.largo < 1.25;
    const limpio = e.nombre.replace(/\s*\([^)]*\)\s*/g, '').trim();
    const tamNom = compacto ? 6.6 : 7.8;
    const tamNum = compacto ? 6.0 : 6.8;
    const px = mx(pt.x), py = my(pt.y);

    const wCaja = Math.max(anchoTextoMm(limpio, 'negrita', tamNom), anchoTextoMm(`${num(area, 2)} m²`, 'mono', tamNum)) + 2.4;
    const tieneAltura = e.techo.z !== null && e.techo.z < piso.datos.alturas.libre.valor - 0.01;
    const hCaja = tieneAltura ? 8.2 : 6.0;
    hoja.colorRelleno('#ffffff');
    hoja.rect(px - wCaja / 2, py - hCaja / 2, wCaja, hCaja, 'f');

    hoja.texto(limpio, px, py - (tieneAltura ? 1.0 : 0.2), { fuente: 'negrita', tam: tamNom, color: '#1f1d1b', alinear: 'centro' });
    hoja.texto(`${num(area, 2)} m²`, px, py + (tieneAltura ? 1.6 : 2.3), { fuente: 'mono', tam: tamNum, color: '#66615b', alinear: 'centro' });
    if (tieneAltura) {
      hoja.texto(`h ${num(e.techo.z, 2)} m`, px, py + 3.8, { fuente: 'mono', tam: 5.4, color: '#66615b', alinear: 'centro' });
    }
  }

  // 10. Medidas de la propuesta sobre el plano (evitando solapes entre etiquetas)
  const hexFuente = { foto: '#2f6b4f', plano: '#2c5b86', tabla: '#2c5b86', supuesto: '#a5620c' };
  const cajasMed = [];
  (medidas ?? []).forEach((med, idx) => {
    if (!med?.a || !med?.b) return;
    const res = piso.medir(med.a, med.b);
    const col = hexFuente[res.fuente] ?? '#9c4a2b';
    const x0 = mx(med.a[0]), y0 = my(med.a[1]);
    const x1 = mx(med.b[0]), y1 = my(med.b[1]);
    hoja.guardar();
    hoja.colorTrazo(col);
    hoja.colorRelleno(col);
    hoja.grosor(0.35);
    hoja.linea(x0, y0, x1, y1);
    hoja.circulo(x0, y0, 0.85, 'f');
    hoja.circulo(x1, y1, 0.85, 'f');

    const etiq = `#${idx + 1} ${num(res.metros, 2)} m`;
    const cx = (x0 + x1) / 2;
    let cy = (y0 + y1) / 2;
    const bw = anchoTextoMm(etiq, 'mono', 6.4) + 2.4;
    const bh = 3.6;
    for (let k = 0; k < 6; k++) {
      const choca = cajasMed.some((c) => Math.abs(c.cx - cx) < (c.bw + bw) / 2 + 1 && Math.abs(c.cy - cy) < bh + 1);
      if (!choca) break;
      cy += (k % 2 === 0 ? 1 : -1) * (bh + 1.4) * Math.ceil((k + 1) / 2);
    }
    cajasMed.push({ cx, cy, bw });
    hoja.colorRelleno('#ffffff');
    hoja.grosor(0.22);
    hoja.rect(cx - bw / 2, cy - 2.3, bw, bh, 'B');
    hoja.texto(etiq, cx, cy + 0.3, { fuente: 'mono', tam: 6.4, color: col, alinear: 'centro' });
    hoja.restaurar();
  });
}

/** Dibuja la escala gráfica exacta a 1:50 (5 metros = 100 mm exactos). */
function dibujarEscalaGrafica(hoja, xMm, yMm) {
  hoja.texto(`${t('pdf.escalaGrafica')} · ${t('pdf.escalaCorta')}`, xMm, yMm - 2.2, { fuente: 'negrita', tam: 7.2, color: '#1f1d1b' });
  const metros = 5;
  const pasoMm = MM_POR_METRO; // 20 mm por metro exacto
  hoja.grosor(0.22);
  hoja.colorTrazo('#1f1d1b');
  for (let i = 0; i < metros; i++) {
    hoja.colorRelleno(i % 2 === 0 ? '#1f1d1b' : '#ffffff');
    hoja.rect(xMm + i * pasoMm, yMm, pasoMm, 2.2, 'B');
  }
  for (let i = 0; i <= metros; i++) {
    hoja.texto(i === metros ? `${i} m` : String(i), xMm + i * pasoMm, yMm + 5.2, {
      fuente: 'mono', tam: 6.6, color: '#1f1d1b', alinear: i === 0 ? 'izq' : i === metros ? 'der' : 'centro',
    });
  }
}

/** Dibuja la tabla de medidas de la propuesta en la posición dada. Devuelve la Y final. */
function dibujarTablaMedidas(hoja, piso, medidas, x, y, ancho) {
  hoja.texto(t('pdf.medidas'), x, y, { fuente: 'negrita', tam: 8.5, color: '#1f1d1b' });
  let cy = y + 3.2;

  if (!medidas.length) {
    hoja.texto(t('pdf.medidasVacio'), x, cy + 1.5, { fuente: 'regular', tam: 7.2, color: '#66615b' });
    return cy + 5;
  }

  const colNum = x;
  const colDist = x + 9;
  const colMarg = x + 28;
  const colFuen = x + 46;
  const colNota = x + 68;

  hoja.colorRelleno('#f5f4f0');
  hoja.rect(x, cy - 2.6, ancho, 4.4, 'f');
  hoja.texto(t('pdf.medidaColNum'), colNum + 1, cy + 0.6, { fuente: 'negrita', tam: 6.8, color: '#66615b' });
  hoja.texto(t('pdf.medidaColDist'), colDist, cy + 0.6, { fuente: 'negrita', tam: 6.8, color: '#66615b' });
  hoja.texto(t('pdf.medidaColMargen'), colMarg, cy + 0.6, { fuente: 'negrita', tam: 6.8, color: '#66615b' });
  hoja.texto(t('pdf.medidaColFuente'), colFuen, cy + 0.6, { fuente: 'negrita', tam: 6.8, color: '#66615b' });
  hoja.texto(t('pdf.medidaColNota'), colNota, cy + 0.6, { fuente: 'negrita', tam: 6.8, color: '#66615b' });
  cy += 4.6;

  const hexFuente = { foto: '#2f6b4f', plano: '#2c5b86', tabla: '#2c5b86', supuesto: '#a5620c' };
  medidas.forEach((med, idx) => {
    if (!med?.a || !med?.b) return;
    const res = piso.medir(med.a, med.b);
    const col = hexFuente[res.fuente] ?? '#1f1d1b';
    hoja.texto(`#${idx + 1}`, colNum + 1, cy, { fuente: 'mono', tam: 7.0, color: col });
    hoja.texto(`${num(res.metros, 2)} m`, colDist, cy, { fuente: 'mono', tam: 7.0, color: '#1f1d1b' });
    hoja.texto(`±${Math.round(res.margen * 100)} cm`, colMarg, cy, { fuente: 'mono', tam: 7.0, color: '#66615b' });
    hoja.texto(t(`pdf.fuente.corta.${res.fuente}`), colFuen, cy, { fuente: 'negrita', tam: 6.8, color: col });
    const notaLin = envolverTexto(med.nota || '—', 'regular', 6.8, Math.max(20, x + ancho - colNota - 1));
    hoja.texto(notaLin[0] ?? '—', colNota, cy, { fuente: 'regular', tam: 6.8, color: '#1f1d1b' });
    cy += 3.6;
    hoja.colorTrazo('#ebe8e1');
    hoja.grosor(0.12);
    hoja.linea(x, cy - 1.5, x + ancho, cy - 1.5);
  });
  return cy + 2;
}

/** Ensambla el PDF 1.4 binario final con fuentes TrueType FlateDecode incrustadas. */
function compilarDocumentoPdf(hojas, titulo) {
  const enc = new TextEncoder();
  const objetos = [];
  const anadirObj = (contenidoBytes) => {
    const id = objetos.length + 1;
    objetos.push(contenidoBytes);
    return id;
  };
  const strBytes = (s) => enc.encode(s);
  const concatenar = (partes) => {
    const total = partes.reduce((a, p) => a + p.length, 0);
    const out = new Uint8Array(total);
    let off = 0;
    for (const p of partes) { out.set(p, off); off += p.length; }
    return out;
  };

  // 1. Crear objetos de las 3 fuentes TrueType incrustadas (/F1 regular, /F2 negrita, /F3 mono)
  const idsFuentes = {};
  for (const [clave, tag] of [['regular', 'F1'], ['negrita', 'F2'], ['mono', 'F3']]) {
    const fd = FUENTES_PDF[clave];
    const ttfZlib = decodificarBase64(fd.zlibBase64);
    const idStream = anadirObj(concatenar([
      strBytes(`<< /Length ${ttfZlib.length} /Length1 ${fd.longitudOriginal} /Filter /FlateDecode >>\nstream\n`),
      ttfZlib,
      strBytes('\nendstream'),
    ]));
    const idDesc = anadirObj(strBytes(
      `<< /Type /FontDescriptor /FontName /${fd.nombre} /Flags ${fd.flags} `
      + `/FontBBox [${fd.bbox.join(' ')}] /ItalicAngle 0 /Ascent ${fd.ascent} `
      + `/Descent ${fd.descent} /CapHeight ${fd.capHeight} /StemV ${fd.stemV} `
      + `/FontFile2 ${idStream} 0 R >>`
    ));
    const idFont = anadirObj(strBytes(
      `<< /Type /Font /Subtype /TrueType /BaseFont /${fd.nombre} `
      + `/FirstChar 32 /LastChar 255 /Widths [${fd.anchos.join(' ')}] `
      + `/FontDescriptor ${idDesc} 0 R /Encoding /WinAnsiEncoding >>`
    ));
    idsFuentes[tag] = idFont;
  }

  // Reservar objeto Pages
  const idPages = anadirObj(strBytes(''));
  const idsPage = [];

  for (const hoja of hojas) {
    const streamBytes = enc.encode(hoja.contenido());
    const idCont = anadirObj(concatenar([
      strBytes(`<< /Length ${streamBytes.length} >>\nstream\n`),
      streamBytes,
      strBytes('endstream'),
    ]));
    const idPage = anadirObj(strBytes(
      `<< /Type /Page /Parent ${idPages} 0 R `
      + `/MediaBox [0 0 ${r(A3_ANCHO_MM * PT_POR_MM)} ${r(A3_ALTO_MM * PT_POR_MM)}] `
      + `/Resources << /Font << /F1 ${idsFuentes.F1} 0 R /F2 ${idsFuentes.F2} 0 R /F3 ${idsFuentes.F3} 0 R >> >> `
      + `/Contents ${idCont} 0 R >>`
    ));
    idsPage.push(idPage);
  }

  objetos[idPages - 1] = strBytes(
    `<< /Type /Pages /Kids [${idsPage.map((id) => `${id} 0 R`).join(' ')}] /Count ${idsPage.length} >>`
  );

  const idCatalog = anadirObj(strBytes(`<< /Type /Catalog /Pages ${idPages} 0 R >>`));

  const ahora = new Date();
  const pad2 = (k) => String(k).padStart(2, '0');
  const fechaPdf = `D:${ahora.getUTCFullYear()}${pad2(ahora.getUTCMonth() + 1)}${pad2(ahora.getUTCDate())}${pad2(ahora.getUTCHours())}${pad2(ahora.getUTCMinutes())}${pad2(ahora.getUTCSeconds())}Z`;
  // Sin /Author, /Creator ni /Producer personales
  const idInfo = anadirObj(strBytes(`<< /Title ${pdfTextoInfo(titulo)} /CreationDate (${fechaPdf}) >>`));

  // Escribir cabecera, cuerpo, tabla xref y trailer
  const partes = [strBytes('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')];
  let offset = partes[0].length;
  const offsets = [0];

  for (let i = 0; i < objetos.length; i++) {
    offsets.push(offset);
    const pref = strBytes(`${i + 1} 0 obj\n`);
    const suf = strBytes('\nendobj\n');
    partes.push(pref, objetos[i], suf);
    offset += pref.length + objetos[i].length + suf.length;
  }

  const xrefPos = offset;
  let xref = `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objetos.length + 1} /Root ${idCatalog} 0 R /Info ${idInfo} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  partes.push(strBytes(xref));

  return concatenar(partes);
}

/**
 * Exporta un plano arquitectónico vectorial PDF en A3 apaisado a escala exacta 1:50.
 * Contrato: exportarPDF(piso, { muebles, medidas, nombre }) → Uint8Array
 */
export function exportarPDF(piso, { muebles = false, medidas = [], nombre = '' } = {}) {
  const [minX, minY, maxX, maxY] = cajaPiso(piso, { incluirMuebles: muebles });
  const anchoPlanoMm = (maxX - minX) * MM_POR_METRO;
  const altoPlanoMm = (maxY - minY) * MM_POR_METRO;
  const medidasValidas = (medidas ?? []).filter((m) => m?.a && m?.b);

  // Comprobar si la planta + cotas exteriores caben junto a la columna derecha en Hoja 1
  const zonaPlantaW = 264;
  const zonaPlantaH = 266;
  const cabeConCartela = anchoPlanoMm + 30 <= zonaPlantaW && altoPlanoMm + 38 <= zonaPlantaH;
  const necesitaSegundaHoja = !cabeConCartela || medidasValidas.length > 4;
  const totalHojas = necesitaSegundaHoja ? 2 : 1;

  const fechaTexto = new Date().toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const sup = piso.superficies();
  const alturas = resumenAlturas(piso);

  const hoja1 = new HojaPdf();
  // Marco exterior de lámina A3
  hoja1.colorTrazo('#1f1d1b');
  hoja1.grosor(0.35);
  hoja1.rect(10, 10, 400, 277, 'S');

  // Zona de dibujo (escala exacta 1:50)
  const dibujoX0 = 12;
  const dibujoY0 = 12;
  const dibujoW = cabeConCartela ? 264 : 396;
  const dibujoH = 273;

  // Centrar el plano dentro de la zona de dibujo dejando espacio a las cotas norte y oeste y a la escala inferior
  const origX = dibujoX0 + (dibujoW - anchoPlanoMm) / 2 - minX * MM_POR_METRO + 6;
  const origY = dibujoY0 + (dibujoH - 20 - altoPlanoMm) / 2 - minY * MM_POR_METRO + 8;

  dibujarPlantaEnPdf(hoja1, piso, { origX, origY, muebles, medidas: medidasValidas });

  // Escala gráfica (100 mm = 5 m exactos) y nota de orientación al pie de la planta
  dibujarEscalaGrafica(hoja1, 18, 272);
  hoja1.texto(t('pdf.norteNota'), 128, 276.5, { fuente: 'regular', tam: 6.8, color: '#66615b' });

  // Columna derecha (cartela) si cabe en Hoja 1; si no, en Hoja 2
  const hojaInfo = cabeConCartela ? hoja1 : new HojaPdf();
  if (!cabeConCartela) {
    hojaInfo.colorTrazo('#1f1d1b');
    hojaInfo.grosor(0.35);
    hojaInfo.rect(10, 10, 400, 277, 'S');
  } else {
    // Separador vertical entre zona de dibujo y cartela
    hoja1.colorTrazo('#d9d5cd');
    hoja1.grosor(0.28);
    hoja1.linea(278, 10, 278, 287);
  }

  const cx = cabeConCartela ? 282 : 18;
  const cw = cabeConCartela ? 124 : 180;
  let y = 18;

  // 1. Cabecera del proyecto
  hojaInfo.texto(piso.datos.proyecto.nombre, cx, y, { fuente: 'negrita', tam: 14, color: '#1f1d1b' });
  y += 5.2;
  hojaInfo.texto(piso.datos.proyecto.subtitulo || t('pdf.subtitulo'), cx, y, { fuente: 'regular', tam: 8.2, color: '#66615b' });
  y += 4.6;
  const lineaMeta = `${t('pdf.fecha')}: ${fechaTexto}  ·  ${muebles ? t('pdf.conMuebles') : t('pdf.sinMuebles')}  ·  ${t('pdf.hoja', { actual: cabeConCartela ? 1 : 2, total: totalHojas })}`;
  hojaInfo.texto(lineaMeta, cx, y, { fuente: 'mono', tam: 6.8, color: '#66615b' });
  y += 4.2;
  if (nombre) {
    hojaInfo.texto(`${t('pdf.propuesta')}: ${nombre}`, cx, y, { fuente: 'negrita', tam: 7.8, color: '#9c4a2b' });
    y += 4.2;
  }
  hojaInfo.texto(t('pdf.escala'), cx, y, { fuente: 'negrita', tam: 7.0, color: '#1f1d1b' });
  y += 3.5;
  hojaInfo.colorTrazo('#1f1d1b');
  hojaInfo.grosor(0.35);
  hojaInfo.linea(cx, y, cx + cw, y);
  y += 4.2;

  // 2. Aviso destacado de fiabilidad / comprobar en obra
  const lineasAviso = envolverTexto(t('aviso.cuerpo'), 'regular', 6.9, cw - 6);
  const altoAviso = 6.2 + lineasAviso.length * 3.1;
  hojaInfo.colorRelleno('#f8f4ef');
  hojaInfo.rect(cx, y, cw, altoAviso, 'f');
  hojaInfo.colorRelleno('#9c4a2b');
  hojaInfo.rect(cx, y, 1.4, altoAviso, 'f');
  hojaInfo.texto(t('aviso.titulo'), cx + 3.4, y + 4.0, { fuente: 'negrita', tam: 7.2, color: '#9c4a2b' });
  let ya = y + 7.4;
  for (const lin of lineasAviso) {
    hojaInfo.texto(lin, cx + 3.4, ya, { fuente: 'regular', tam: 6.9, color: '#1f1d1b' });
    ya += 3.1;
  }
  y += altoAviso + 5.5;

  // 3. Cuadro de superficies útiles junto a la tabla del promotor
  hojaInfo.texto(t('pdf.cuadroSuperficies'), cx, y, { fuente: 'negrita', tam: 8.5, color: '#1f1d1b' });
  y += 4.2;
  const xEst = cx + 1;
  const xMod = cx + cw - 36;
  const xPro = cx + cw - 17;
  const xDif = cx + cw - 1;

  hojaInfo.colorRelleno('#f5f4f0');
  hojaInfo.rect(cx, y - 3.0, cw, 4.6, 'f');
  hojaInfo.texto(t('pdf.colEstancia'), xEst, y + 0.3, { fuente: 'negrita', tam: 6.8, color: '#66615b' });
  hojaInfo.texto(t('pdf.colModelo'), xMod, y + 0.3, { fuente: 'negrita', tam: 6.8, color: '#66615b', alinear: 'der' });
  hojaInfo.texto(t('pdf.colPromotor'), xPro, y + 0.3, { fuente: 'negrita', tam: 6.8, color: '#66615b', alinear: 'der' });
  hojaInfo.texto(t('pdf.colDif'), xDif, y + 0.3, { fuente: 'negrita', tam: 6.8, color: '#66615b', alinear: 'der' });
  y += 4.8;

  for (const fila of sup.filas) {
    const etiq = `${fila.numero}. ${fila.nombre}`;
    hojaInfo.texto(etiq, xEst, y, { fuente: 'regular', tam: 7.0, color: '#1f1d1b' });
    hojaInfo.texto(num(fila.modelo, 2), xMod, y, { fuente: 'mono', tam: 7.0, color: '#1f1d1b', alinear: 'der' });
    hojaInfo.texto(num(fila.m2, 2), xPro, y, { fuente: 'mono', tam: 7.0, color: '#66615b', alinear: 'der' });
    const difTxt = (fila.diferencia >= 0 ? '+' : '') + num(fila.diferencia, 2);
    hojaInfo.texto(difTxt, xDif, y, { fuente: 'mono', tam: 6.8, color: Math.abs(fila.diferencia) > 0.15 ? '#9c4a2b' : '#66615b', alinear: 'der' });
    y += 3.8;
    hojaInfo.colorTrazo('#ebe8e1');
    hojaInfo.grosor(0.12);
    hojaInfo.linea(cx, y - 1.6, cx + cw, y - 1.6);
  }

  // Totales
  hojaInfo.colorTrazo('#1f1d1b');
  hojaInfo.grosor(0.24);
  hojaInfo.linea(cx, y - 1.6, cx + cw, y - 1.6);
  y += 0.6;
  hojaInfo.texto(t('pdf.totalInterior'), xEst, y, { fuente: 'negrita', tam: 7.2, color: '#1f1d1b' });
  hojaInfo.texto(num(sup.totalInterior, 2), xMod, y, { fuente: 'mono', tam: 7.2, color: '#1f1d1b', alinear: 'der' });
  hojaInfo.texto(num(sup.totalTabla, 2), xPro, y, { fuente: 'mono', tam: 7.2, color: '#1f1d1b', alinear: 'der' });
  const difTot = sup.totalInterior - sup.totalTabla;
  hojaInfo.texto((difTot >= 0 ? '+' : '') + num(difTot, 2), xDif, y, { fuente: 'mono', tam: 7.0, color: '#1f1d1b', alinear: 'der' });
  y += 4.2;

  if (piso.datos.tabla?.construida) {
    hojaInfo.texto(t('pdf.construida'), xEst, y, { fuente: 'regular', tam: 6.8, color: '#66615b' });
    hojaInfo.texto(`${num(piso.datos.tabla.construida, 2)} m²`, xPro, y, { fuente: 'mono', tam: 6.8, color: '#66615b', alinear: 'der' });
    y += 4.8;
  }

  // 4. Alturas libres
  hojaInfo.texto(t('pdf.alturas'), cx, y, { fuente: 'negrita', tam: 8.5, color: '#1f1d1b' });
  y += 4.2;
  for (const a of alturas) {
    const desc = envolverTexto(a.espacios.join(', '), 'regular', 6.8, cw - 24);
    hojaInfo.texto(`${num(a.z, 2)} m`, cx + 1, y, { fuente: 'mono', tam: 7.2, color: '#1f1d1b' });
    hojaInfo.texto(`±${Math.round(a.margen * 100)} cm`, cx + 13.5, y, { fuente: 'mono', tam: 6.4, color: '#66615b' });
    for (let i = 0; i < desc.length; i++) {
      hojaInfo.texto(desc[i], cx + 24, y + i * 3.1, { fuente: 'regular', tam: 6.8, color: '#1f1d1b' });
    }
    y += Math.max(3.8, desc.length * 3.1 + 1.0);
  }
  y += 2.5;

  // 5. Leyenda de fiabilidad y grafismo
  hojaInfo.texto(t('pdf.fiabilidad'), cx, y, { fuente: 'negrita', tam: 8.5, color: '#1f1d1b' });
  y += 4.2;
  const leyFuentes = [
    ['foto', '#2f6b4f', piso.datos.fuentes.foto?.margen ?? 0.03],
    ['plano', '#2c5b86', piso.datos.fuentes.plano?.margen ?? 0.04],
    ['supuesto', '#a5620c', piso.datos.fuentes.supuesto?.margen ?? 0.1],
  ];
  for (const [clave, hex, mrg] of leyFuentes) {
    hojaInfo.colorRelleno(hex);
    hojaInfo.rect(cx + 1, y - 2.3, 3.0, 2.4, 'f');
    hojaInfo.texto(t(`pdf.fuente.${clave}`), cx + 6, y, { fuente: 'negrita', tam: 7.0, color: '#1f1d1b' });
    hojaInfo.texto(`±${Math.round(mrg * 100)} cm`, cx + cw - 1, y, { fuente: 'mono', tam: 6.8, color: hex, alinear: 'der' });
    y += 3.8;
  }

  // Leyenda gráfica rápida (muros, tabiques, falso techo)
  y += 1.5;
  hojaInfo.colorRelleno('#2a2724');
  hojaInfo.rect(cx + 1, y - 2.1, 6, 2.0, 'f');
  hojaInfo.texto(t('pdf.leyendaMuro'), cx + 8.5, y, { fuente: 'regular', tam: 6.8, color: '#66615b' });
  hojaInfo.colorRelleno('#57524b');
  hojaInfo.rect(cx + 38, y - 2.1, 6, 2.0, 'f');
  hojaInfo.texto(t('pdf.leyendaTabique'), cx + 45.5, y, { fuente: 'regular', tam: 6.8, color: '#66615b' });
  hojaInfo.guardar();
  hojaInfo.colorTrazo('#8c867e');
  hojaInfo.grosor(0.28);
  hojaInfo.discontinua([1.6, 1.0]);
  hojaInfo.linea(cx + 72, y - 1.1, cx + 80, y - 1.1);
  hojaInfo.restaurar();
  hojaInfo.texto(t('pdf.leyendaFalsoTecho'), cx + 81.5, y, { fuente: 'regular', tam: 6.8, color: '#66615b' });
  y += 6.2;

  // 6. Medidas de la propuesta (en Hoja 1 si caben; si no, en Hoja 2)
  const hojas = [hoja1];
  if (necesitaSegundaHoja) {
    const hoja2 = cabeConCartela ? new HojaPdf() : hojaInfo;
    if (cabeConCartela) {
      hoja2.colorTrazo('#1f1d1b');
      hoja2.grosor(0.35);
      hoja2.rect(10, 10, 400, 277, 'S');
      hoja2.texto(`${piso.datos.proyecto.nombre} — ${t('pdf.medidas')}`, 18, 22, { fuente: 'negrita', tam: 13, color: '#1f1d1b' });
      hoja2.texto(`${t('pdf.fecha')}: ${fechaTexto}  ·  ${t('pdf.hoja', { actual: 2, total: 2 })}`, 402, 22, { fuente: 'mono', tam: 7.5, color: '#66615b', alinear: 'der' });
      hoja2.colorTrazo('#1f1d1b');
      hoja2.grosor(0.3);
      hoja2.linea(18, 26, 402, 26);
      dibujarTablaMedidas(hoja2, piso, medidasValidas, 18, 35, 384);
      // Repetir aviso de obra al pie de hoja 2
      hoja2.texto(`${t('aviso.titulo')} — ${t('aviso.corto')}`, 18, 280, { fuente: 'negrita', tam: 7.5, color: '#9c4a2b' });
    } else {
      dibujarTablaMedidas(hoja2, piso, medidasValidas, 212, 18, 190);
    }
    hojas.push(hoja2);
  } else {
    dibujarTablaMedidas(hojaInfo, piso, medidasValidas, cx, y, cw);
  }

  const tituloPdf = nombre ? `${piso.datos.proyecto.nombre} — ${nombre}` : piso.datos.proyecto.nombre;
  return compilarDocumentoPdf(hojas, tituloPdf);
}
