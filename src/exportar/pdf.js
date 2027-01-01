// Exportador PDF 1.4 vectorial A3 apaisado a escala exacta: 1:50 (1 m = 20 mm) o, si no cabe, 1:75.
// Tipografía TrueType incrustada (Hanken Grotesk + IBM Plex Mono) con tildes, m² y signo menos «−».
// Síncrono, sin DOM, sin peticiones externas, sin autor ni datos personales.
import { num, cmMargen } from '../nucleo/piso.js';
import textosExp from '../i18n/es/exportar.js';
import { cajaPiso, cotasExteriores, resumenAlturas } from '../plano/geometria.js';
import { nombreReforma } from '../plano/reforma.js';
import { dibujarPlantaEnPdf } from './planta-pdf.js';
import { FUENTES_PDF } from './fuentes-pdf.js';

export const PT_POR_MM = 72 / 25.4;
export const A3_ANCHO_MM = 420;
export const A3_ALTO_MM = 297;
export const ESCALA_DENOM = 50; // 1:50 → 1 m = 20 mm exactos en papel
export const MM_POR_METRO = 1000 / ESCALA_DENOM; // 20 mm
const ESCALAS = [ESCALA_DENOM, 75, 100];
export const PT_POR_METRO = MM_POR_METRO * PT_POR_MM; // 56.69291338582677 pt

const t = (clave, datos = {}) =>
  (textosExp[clave] ?? clave).replace(/\{(\w+)\}/g, (_, k) => datos[k] ?? `{${k}}`);

// Tabla inversa Unicode → byte WinAnsi (CP1252) + hueco 0x81 reservado para signo menos «−» (U+2212)
const UNI_A_WINANSI = new Map([
  [0x20AC, 0x80], [0x2212, 0x81], [0x201A, 0x82], [0x0192, 0x83], [0x201E, 0x84], [0x2026, 0x85],
  [0x2020, 0x86], [0x2021, 0x87], [0x02C6, 0x88], [0x2030, 0x89], [0x0160, 0x8A],
  [0x2039, 0x8B], [0x0152, 0x8C], [0x017D, 0x8E], [0x2018, 0x91], [0x2019, 0x92],
  [0x201C, 0x93], [0x201D, 0x94], [0x2022, 0x95], [0x2013, 0x96], [0x2014, 0x97],
  [0x02DC, 0x98], [0x2122, 0x99], [0x0161, 0x9A], [0x203A, 0x9B], [0x0153, 0x9C],
  [0x017E, 0x9E], [0x0178, 0x9F],
  [0x2248, 0x7E], // ≈ → '~'
]);

function codigoWinAnsi(cp) {
  if (cp >= 0x20 && cp <= 0x7E) return cp;
  if (cp >= 0xA0 && cp <= 0xFF) return cp;
  return UNI_A_WINANSI.get(cp) ?? 0x3F; // '?'
}

/** CMap ToUnicode para que lectores y extractores recuperen «−» (U+2212) y todo WinAnsi. */
function generarToUnicodeCmap() {
  const pares = [];
  for (const [uni, byte] of UNI_A_WINANSI.entries()) {
    if (byte >= 0x80 && byte <= 0x9F) {
      pares.push(`<${byte.toString(16).toUpperCase().padStart(2, '0')}> <${uni.toString(16).toUpperCase().padStart(4, '0')}>`);
    }
  }
  return [
    '/CIDInit /ProcSet findresource begin',
    '12 dict begin',
    'begincmap',
    '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
    '/CMapName /WinAnsiMinus def',
    '/CMapType 2 def',
    '1 begincodespacerange',
    '<20> <FF>',
    'endcodespacerange',
    '2 beginbfrange',
    '<20> <7E> <0020>',
    '<A0> <FF> <00A0>',
    'endbfrange',
    `${pares.length} beginbfchar`,
    ...pares,
    'endbfchar',
    'endcmap',
    'CMapName currentdict /CMap defineresource pop',
    'end',
    'end',
  ].join('\n');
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

function anchosFuente(claveFuente) {
  const f = FUENTES_PDF[claveFuente];
  const arr = [...f.anchos];
  // 0x81 usa el glifo endash (0x96) para el signo menos «−»
  arr[0x81 - 32] = f.anchos[0x96 - 32];
  return arr;
}

/** Ancho exacto de una cadena en mm usando la tabla de métricas de la fuente incrustada. */
function anchoTextoMm(str, claveFuente, tamPt) {
  const anchos = anchosFuente(claveFuente);
  let suma = 0;
  for (const ch of String(str ?? '')) {
    const b = codigoWinAnsi(ch.codePointAt(0));
    const idx = b - 32;
    suma += idx >= 0 && idx < anchos.length ? anchos[idx] : 500;
  }
  return ((suma / 1000) * tamPt) / PT_POR_MM;
}

/** Formatea una diferencia numérica usando «+» y el signo menos tipográfico «−». */
function formatearDiferencia(v) {
  if (Math.abs(v) < 0.005) return '0,00';
  return (v > 0 ? '+' : '−') + num(Math.abs(v), 2);
}

/** Parte texto de un párrafo en líneas que caben en `maxAnchoMm` (rompe palabras muy largas si hace falta). */
function envolverTexto(str, claveFuente, tamPt, maxAnchoMm) {
  const palabras = String(str ?? '').trim().split(/\s+/).filter(Boolean);
  if (!palabras.length) return [];
  const lineas = [];
  const partirPalabra = (pal) => {
    const trozos = [];
    let cur = '';
    for (const ch of pal) {
      if (cur && anchoTextoMm(cur + ch, claveFuente, tamPt) > maxAnchoMm) {
        trozos.push(cur);
        cur = ch;
      } else {
        cur += ch;
      }
    }
    if (cur) trozos.push(cur);
    return trozos;
  };
  let actual = '';
  for (const pal of palabras) {
    if (!actual) {
      if (anchoTextoMm(pal, claveFuente, tamPt) <= maxAnchoMm) {
        actual = pal;
      } else {
        const trozos = partirPalabra(pal);
        lineas.push(...trozos.slice(0, -1));
        actual = trozos.at(-1) ?? '';
      }
    } else {
      const prueba = `${actual} ${pal}`;
      if (anchoTextoMm(prueba, claveFuente, tamPt) <= maxAnchoMm) {
        actual = prueba;
      } else {
        lineas.push(actual);
        if (anchoTextoMm(pal, claveFuente, tamPt) <= maxAnchoMm) {
          actual = pal;
        } else {
          const trozos = partirPalabra(pal);
          lineas.push(...trozos.slice(0, -1));
          actual = trozos.at(-1) ?? '';
        }
      }
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

/**
 * Envuelve texto multilínea conservando saltos de línea explícitos y líneas en blanco (párrafos).
 * Devuelve un array de cadenas; `''` representa un salto de párrafo.
 */
function envolverParrafos(str, claveFuente, tamPt, maxAnchoMm) {
  const raw = String(str ?? '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  for (const linea of raw) {
    const limpia = linea.trim();
    if (!limpia) {
      if (out.length && out.at(-1) !== '') out.push('');
      continue;
    }
    out.push(...envolverTexto(limpia, claveFuente, tamPt, maxAnchoMm));
  }
  while (out.length && out.at(-1) === '') out.pop();
  return out;
}

function resolverPropuestaPdf(piso, { propuesta = null, nombre = '' } = {}) {
  if (propuesta && typeof propuesta === 'object') {
    const nom = String(propuesta.nombre ?? '').trim();
    const notas = String(propuesta.notas ?? '').replace(/\r\n?/g, '\n').trim();
    if (nom || notas) return { hayPropuesta: true, nombre: nom, notas };
    return { hayPropuesta: false, nombre: '', notas: '' };
  }
  const nom = String(nombre ?? '').trim();
  const nomProyecto = String(piso.datos.proyecto?.nombre ?? '').trim();
  if (!nom || nom.toLowerCase() === nomProyecto.toLowerCase()) {
    return { hayPropuesta: false, nombre: '', notas: '' };
  }
  return { hayPropuesta: true, nombre: nom, notas: '' };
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
 * Lienzo vectorial de una página apaisada en milímetros desde la esquina superior izquierda
 * (x crece a la derecha, y crece hacia abajo). Convierte exactamente a puntos PDF (origen abajo-izquierda).
 */
class HojaPdf {
  constructor() {
    this.ops = [];
    this.altoMm = A3_ALTO_MM;
    this.anchoMm = A3_ANCHO_MM;
  }
  px(xMm) { return r(xMm * PT_POR_MM); }
  py(yMm) { return r((this.altoMm - yMm) * PT_POR_MM); }

  girar(x, y, grados) {
    const a = -grados * Math.PI / 180, c = +Math.cos(a).toFixed(9), s = +Math.sin(a).toFixed(9);
    const u = this.px(x), v = this.py(y);
    this.ops.push(`${c} ${s} ${-s} ${c} ${r(u * (1 - c) + v * s)} ${r(v * (1 - c) - u * s)} cm`);
  }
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

  rect(x, y, w, h, modo = 'S', rx = 0) {
    const rad = Math.min(rx, w / 2, h / 2);
    if (rad <= 0.05) {
      this.ops.push(`${this.px(x)} ${this.py(y + h)} ${r(w * PT_POR_MM)} ${r(h * PT_POR_MM)} re ${modo}`);
      return;
    }
    const k = 0.5522847498 * rad;
    const p = (mx, my) => `${this.px(mx)} ${this.py(my)}`;
    this.ops.push(
      `${p(x + rad, y)} m `
      + `${p(x + w - rad, y)} l `
      + `${p(x + w - rad + k, y)} ${p(x + w, y + rad - k)} ${p(x + w, y + rad)} c `
      + `${p(x + w, y + h - rad)} l `
      + `${p(x + w, y + h - rad + k)} ${p(x + w - rad + k, y + h)} ${p(x + w - rad, y + h)} c `
      + `${p(x + rad, y + h)} l `
      + `${p(x + rad - k, y + h)} ${p(x, y + h - rad + k)} ${p(x, y + h - rad)} c `
      + `${p(x, y + rad)} l `
      + `${p(x, y + rad - k)} ${p(x + rad - k, y)} ${p(x + rad, y)} c h ${modo}`
    );
  }

  poligono(ptsMm, modo = 'S') {
    if (!ptsMm.length) return;
    const cmds = [`${this.px(ptsMm[0][0])} ${this.py(ptsMm[0][1])} m`];
    for (let i = 1; i < ptsMm.length; i++) cmds.push(`${this.px(ptsMm[i][0])} ${this.py(ptsMm[i][1])} l`);
    cmds.push('h', modo);
    this.ops.push(cmds.join(' '));
  }

  circulo(cx, cy, radMm, modo = 'S') {
    this.elipse(cx, cy, radMm, radMm, modo);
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
      const px = this.px(xMm);
      const py = this.py(yMm - dx);
      this.ops.push(`BT ${ref} ${r(tam)} Tf 0 1 -1 0 ${px} ${py} Tm ${pdfTexto(str)} Tj ET`);
    }
  }

  contenido() {
    return this.ops.join('\n') + '\n';
  }
}

function dibujarEscalaGrafica(hoja, xMm, yMm, escala) {
  hoja.texto(`${t('pdf.escalaGrafica')} · ${t('pdf.escalaCorta', { escala })}`, xMm, yMm - 2.2, { fuente: 'negrita', tam: 7.2, color: '#1f1d1b' });
  const metros = 5;
  const pasoMm = 1000 / escala;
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

/** Prepara filas de medidas con líneas envueltas de nota y diferencia de altura si es distinta de cero. */
function prepararFilasMedidas(piso, medidas, anchoNotaMm, tamNota = 6.8) {
  const validas = (medidas ?? []).filter((med) => med?.a && med?.b);
  return validas.map((med, idx) => {
    const res = piso.medir(med.a, med.b);
    const partes = [];
    if (med.nota && String(med.nota).trim()) partes.push(String(med.nota).trim());
    if (res.vertical >= 0.005) partes.push(t('pdf.diferenciaAltura', { z: num(res.vertical, 2) }));
    const textoNota = partes.join(' · ') || '—';
    const lineasNota = envolverTexto(textoNota, 'regular', tamNota, Math.max(18, anchoNotaMm));
    return { med, idx, res, lineasNota };
  });
}

function altoTablaMedidas(piso, medidas, ancho) {
  const validas = (medidas ?? []).filter((med) => med?.a && med?.b);
  if (!validas.length) return 10;
  const colNotaOff = Math.min(68, ancho * 0.54);
  const filas = prepararFilasMedidas(piso, validas, Math.max(20, ancho - colNotaOff - 1), 6.8);
  let alto = 3.2 + 4.8;
  for (const f of filas) alto += Math.max(3.9, f.lineasNota.length * 3.0 + 1.1);
  return alto + 2;
}

function altoBloqueNotas(lineas, { pasoLinea = 3.1, pasoVacio = 1.8 } = {}) {
  if (!lineas.length) return 0;
  let alto = 4.4;
  for (const l of lineas) alto += l ? pasoLinea : pasoVacio;
  return alto + 4.0;
}

/** Dibuja un bloque de notas con saltos de línea y párrafos; devuelve cuántas líneas se dibujaron y la Y final. */
function dibujarBloqueNotas(hoja, lineas, inicioIdx, x, y, ancho, yMax, {
  tam = 7.0,
  pasoLinea = 3.1,
  pasoVacio = 1.8,
  mostrarTitulo = true,
} = {}) {
  let cy = y;
  if (mostrarTitulo) {
    hoja.texto(t('pdf.notasPropuesta'), x, cy, { fuente: 'negrita', tam: tam > 7.5 ? 9.0 : 8.5, color: '#1f1d1b' });
    cy += 4.2;
  }
  const yCajaIni = cy - 2.6;
  let i = inicioIdx;
  const dibujadas = [];
  while (i < lineas.length) {
    const lin = lineas[i];
    const paso = lin ? pasoLinea : pasoVacio;
    if (cy + paso > yMax && dibujadas.length > 0) break;
    dibujadas.push({ lin, y: cy });
    cy += paso;
    i++;
  }
  const altoCaja = Math.max(5, cy - yCajaIni + 1.2);
  hoja.colorRelleno('#faf9f6');
  hoja.rect(x, yCajaIni, ancho, altoCaja, 'f');
  hoja.colorRelleno('#9c4a2b');
  hoja.rect(x, yCajaIni, 1.2, altoCaja, 'f');
  for (const item of dibujadas) {
    if (item.lin) {
      hoja.texto(item.lin, x + 3.2, item.y, { fuente: 'regular', tam, color: '#1f1d1b' });
    }
  }
  return { siguienteIdx: i, yFinal: yCajaIni + altoCaja + 4.0 };
}

/** Hoja «Qué cambia» de una reforma: la explicación a la izquierda y las cuatro listas en dos columnas. */
function dibujarQueCambia(hoja, { texto, posicion, posicionesDe, obra }) {
  const tinta = '#1f1d1b', acento = '#9c4a2b', gris = '#66615b';
  const parrafo = (str, x, y, ancho, tam, paso, color = tinta) => {
    for (const lin of envolverTexto(str, 'regular', tam, ancho)) { hoja.texto(lin, x, y, { fuente: 'regular', tam, color }); y += paso; }
    return y;
  };
  hoja.texto(t('pdf.cambia'), 18, 45, { fuente: 'negrita', tam: 26, color: tinta });
  let y = parrafo(texto, 18, 58, 104, 12.5, 6.2);
  if (posicion?.texto) {
    y += 7;
    hoja.texto(posicionesDe ? t('pdf.cambiaPosicion', { de: posicionesDe, nombre: posicion.nombre.toLowerCase() }) : posicion.nombre, 18, y, { fuente: 'negrita', tam: 13, color: acento });
    y = parrafo(posicion.texto, 18, y + 7, 104, 11.5, 5.8);
  }
  parrafo(t('pdf.cambiaAviso'), 18, y + 9, 104, 10, 5, gris);
  // Si las listas crecen, encogen todas a la vez hasta que quepan.
  const listas = (k, pintar) => [[['quita', 'pone'], 142], [['queda', 'confirmar'], 278]].map(([claves, x]) => {
    let fila = 45;
    for (const clave of claves) {
      if (!obra?.[clave]?.length) continue;
      if (pintar) hoja.texto(t('pdf.obra.' + clave), x, fila, { fuente: 'negrita', tam: 14 * k, color: acento });
      if (pintar) { hoja.colorTrazo('#d9d5cd'); hoja.grosor(0.2); hoja.linea(x, fila + 3 * k, x + 122, fila + 3 * k); }
      fila += 10.5 * k;
      for (const frase of obra[clave]) {
        for (const [i, lin] of envolverTexto(frase, 'regular', 11.5 * k, 116).entries()) {
          if (pintar && !i) { hoja.colorRelleno(acento); hoja.circulo(x + 1.2, fila - 1.3 * k, 0.75 * k, 'f'); }
          if (pintar) hoja.texto(lin, x + 6, fila, { fuente: 'regular', tam: 11.5 * k, color: tinta });
          fila += 5.6 * k;
        }
        fila += 2.6 * k;
      }
      fila += 9 * k;
    }
    return fila - 11.6 * k;
  });
  let k = 1;
  while (k > 0.55 && Math.max(...listas(k)) > 268) k -= 0.05;
  listas(k, true);
}

/** Dibuja la tabla de medidas (o un tramo de ella hasta `yMax`). Devuelve `{ siguienteIdx, yFinal }`. */
function dibujarTablaMedidas(hoja, piso, medidas, x, y, ancho, {
  inicioIdx = 0,
  yMax = 282,
  mostrarTitulo = true,
  tam = 7.0,
} = {}) {
  let cy = y;
  if (mostrarTitulo) {
    hoja.texto(t('pdf.medidas'), x, cy, { fuente: 'negrita', tam: tam > 7.5 ? 9.0 : 8.5, color: '#1f1d1b' });
    cy += 3.2;
  }

  const validas = (medidas ?? []).filter((med) => med?.a && med?.b);
  if (!validas.length) {
    hoja.texto(t('pdf.medidasVacio'), x, cy + 1.5, { fuente: 'regular', tam: 7.2, color: '#66615b' });
    return { siguienteIdx: 0, yFinal: cy + 5 };
  }

  const colNum = x;
  const colDist = x + 9;
  const colMarg = x + 28;
  const colFuen = x + 46;
  const colNota = x + 68;
  const tamNota = Math.max(6.8, tam - 0.2);
  const filas = prepararFilasMedidas(piso, validas, Math.max(20, x + ancho - colNota - 1), tamNota);

  hoja.colorRelleno('#f5f4f0');
  hoja.rect(x, cy - 2.6, ancho, 4.4, 'f');
  hoja.texto(t('pdf.medidaColNum'), colNum + 1, cy + 0.6, { fuente: 'negrita', tam: 6.8, color: '#66615b' });
  hoja.texto(t('pdf.medidaColDist'), colDist, cy + 0.6, { fuente: 'negrita', tam: 6.8, color: '#66615b' });
  hoja.texto(t('pdf.medidaColMargen'), colMarg, cy + 0.6, { fuente: 'negrita', tam: 6.8, color: '#66615b' });
  hoja.texto(t('pdf.medidaColFuente'), colFuen, cy + 0.6, { fuente: 'negrita', tam: 6.8, color: '#66615b' });
  hoja.texto(t('pdf.medidaColNota'), colNota, cy + 0.6, { fuente: 'negrita', tam: 6.8, color: '#66615b' });
  cy += 4.8;

  const hexFuente = { foto: '#2f6b4f', plano: '#2c5b86', tabla: '#2c5b86', supuesto: '#a5620c' };
  let i = inicioIdx;
  while (i < filas.length) {
    const fila = filas[i];
    const paso = Math.max(3.9, fila.lineasNota.length * 3.0 + 1.1);
    if (cy + paso > yMax && i > inicioIdx) break;
    const col = hexFuente[fila.res.fuente] ?? '#1f1d1b';
    hoja.texto(`#${fila.idx + 1}`, colNum + 1, cy, { fuente: 'mono', tam, color: col });
    hoja.texto(`${num(fila.res.metros, 2)} m`, colDist, cy, { fuente: 'mono', tam, color: '#1f1d1b' });
    hoja.texto(`±${cmMargen(fila.res.margen)} cm`, colMarg, cy, { fuente: 'mono', tam, color: '#66615b' });
    hoja.texto(t(`pdf.fuente.corta.${fila.res.fuente}`), colFuen, cy, { fuente: 'negrita', tam: tamNota, color: col });
    fila.lineasNota.forEach((lin, li) => {
      hoja.texto(lin, colNota, cy + li * 3.0, { fuente: 'regular', tam: tamNota, color: '#1f1d1b' });
    });
    const ySep = cy + paso - 2.65;
    if (i < filas.length - 1) {
      hoja.colorTrazo('#ebe8e1');
      hoja.grosor(0.12);
      hoja.linea(x, ySep, x + ancho, ySep);
    }
    cy += paso;
    i++;
  }
  return { siguienteIdx: i, yFinal: cy + 2 };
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

  // Codificación WinAnsi + signo menos tipográfico en 0x81 (/endash) con ToUnicode a U+2212
  const idEnc = anadirObj(strBytes('<< /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [129 /endash] >>'));
  const cmapBytes = strBytes(generarToUnicodeCmap());
  const idToUni = anadirObj(concatenar([
    strBytes(`<< /Length ${cmapBytes.length} >>\nstream\n`),
    cmapBytes,
    strBytes('\nendstream'),
  ]));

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
      + `/FirstChar 32 /LastChar 255 /Widths [${anchosFuente(clave).join(' ')}] `
      + `/FontDescriptor ${idDesc} 0 R /Encoding ${idEnc} 0 R /ToUnicode ${idToUni} 0 R >>`
    ));
    idsFuentes[tag] = idFont;
  }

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
      + `/MediaBox [0 0 ${r(hoja.anchoMm * PT_POR_MM)} ${r(hoja.altoMm * PT_POR_MM)}] `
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
 * Exporta un plano arquitectónico vectorial PDF en A3 apaisado, a la mayor escala de ESCALAS en que cabe.
 * Contrato: exportarPDF(piso, { muebles, medidas, nombre, propuesta }) → Uint8Array
 */
export function exportarPDF(piso, { muebles = false, medidas = [], nombre = '', propuesta = null } = {}) {
  const encajar = (escala) => {
    const papel = escala / ESCALA_DENOM, mm = 1000 / escala;
    const [x0, y0, x1, y1] = cajaPiso(piso, { incluirMuebles: muebles, acotar: 'total', papel });
    return { escala, papel, mm, minX: x0, minY: y0, anchoPlanoMm: (x1 - x0) * mm, altoPlanoMm: (y1 - y0) * mm };
  };
  const encajes = ESCALAS.map(encajar);
  const { escala, papel, mm, minX, minY, anchoPlanoMm, altoPlanoMm } =
    encajes.find((e) => e.altoPlanoMm <= 228 && e.anchoPlanoMm <= 366) ?? encajes.at(-1);
  const medidasValidas = (medidas ?? []).filter((m) => m?.a && m?.b);
  const prop = resolverPropuestaPdf(piso, { propuesta, nombre });

  const zonaPlantaW = 264;
  const cabeConCartela = anchoPlanoMm + 30 <= zonaPlantaW && altoPlanoMm + 38 <= 266;

  const fechaTexto = new Date().toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const sup = piso.superficies();
  const reforma = nombreReforma(piso);
  const alturas = resumenAlturas(piso);

  const hoja1 = new HojaPdf();
  hoja1.colorTrazo('#1f1d1b');
  hoja1.grosor(0.35);
  hoja1.rect(10, 10, 400, 277, 'S');

  const dibujoX0 = 12;
  const dibujoY0 = 12;
  const dibujoW = cabeConCartela ? zonaPlantaW : 396;
  const dibujoH = 273;

  const origX = dibujoX0 + (dibujoW - anchoPlanoMm) / 2 - minX * mm + 6;
  const origY = dibujoY0 + (dibujoH - 20 - altoPlanoMm) / 2 - minY * mm + 8;

  dibujarPlantaEnPdf(hoja1, piso, { origX, origY, escala: mm, papel, anchoTextoMm, muebles, medidas: medidasValidas, zona: [dibujoX0, dibujoY0, dibujoX0 + dibujoW - 2, 268] });

  dibujarEscalaGrafica(hoja1, 18, 272, escala);
  hoja1.texto(t(cotasExteriores(piso).cadenaNorte.length ? 'pdf.norteNota' : 'dxf.notaNorte'), 128, 276.5, { fuente: 'regular', tam: 6.8, color: '#66615b' });

  const hojas = [hoja1];
  const hojaInfo = cabeConCartela ? hoja1 : new HojaPdf();
  if (!cabeConCartela) {
    hojaInfo.colorTrazo('#1f1d1b');
    hojaInfo.grosor(0.35);
    hojaInfo.rect(10, 10, 400, 277, 'S');
    hojas.push(hojaInfo);
  } else {
    hoja1.colorTrazo('#d9d5cd');
    hoja1.grosor(0.28);
    hoja1.linea(278, 10, 278, 287);
  }

  const cx = cabeConCartela ? 282 : 18;
  const cw = cabeConCartela ? 124 : 180;
  let y = 17.5;

  // 1. Cabecera del proyecto
  hojaInfo.texto(piso.datos.proyecto.nombre, cx, y, { fuente: 'negrita', tam: 14, color: '#1f1d1b' });
  y += 5.0;
  hojaInfo.texto(piso.datos.proyecto.subtitulo || t('pdf.subtitulo', { escala }), cx, y, { fuente: 'regular', tam: 8.2, color: '#66615b' });
  y += 4.4;
  // Reservamos la línea de metadatos (fecha · muebles · hoja X de N) para escribir el total real al final
  const yMeta = y;
  y += 4.0;
  const etiquetaProp = prop.hayPropuesta
    ? (prop.nombre ? `${t('pdf.propuesta')}: ${prop.nombre}` : t('pdf.propuesta'))
    : t('pdf.estadoActual');
  const cabecera = reforma ? [reforma, prop.hayPropuesta && etiquetaProp].filter(Boolean) : [etiquetaProp];
  for (const lin of cabecera.flatMap((l) => envolverTexto(l, 'negrita', 7.8, cw))) {
    hojaInfo.texto(lin, cx, y, { fuente: 'negrita', tam: 7.8, color: prop.hayPropuesta || reforma ? '#9c4a2b' : '#1f1d1b' });
    y += 3.6;
  }
  y += 0.4;
  hojaInfo.texto(t('pdf.escala', { escala }), cx, y, { fuente: 'negrita', tam: 7.0, color: '#1f1d1b' });
  y += 3.2;
  hojaInfo.colorTrazo('#1f1d1b');
  hojaInfo.grosor(0.35);
  hojaInfo.linea(cx, y, cx + cw, y);
  y += 3.8;

  // 2. Aviso destacado de fiabilidad / comprobar en obra
  const lineasAviso = envolverTexto(t('aviso.cuerpo'), 'regular', 6.8, cw - 6);
  const altoAviso = 5.8 + lineasAviso.length * 3.0;
  hojaInfo.colorRelleno('#f8f4ef');
  hojaInfo.rect(cx, y, cw, altoAviso, 'f');
  hojaInfo.colorRelleno('#9c4a2b');
  hojaInfo.rect(cx, y, 1.4, altoAviso, 'f');
  hojaInfo.texto(t('aviso.titulo'), cx + 3.4, y + 3.8, { fuente: 'negrita', tam: 7.1, color: '#9c4a2b' });
  let ya = y + 7.1;
  for (const lin of lineasAviso) {
    hojaInfo.texto(lin, cx + 3.4, ya, { fuente: 'regular', tam: 6.8, color: '#1f1d1b' });
    ya += 3.0;
  }
  y += altoAviso + 4.8;

  // 3. Cuadro de superficies útiles junto a la tabla del promotor
  hojaInfo.texto(t('pdf.cuadroSuperficies'), cx, y, { fuente: 'negrita', tam: 8.5, color: '#1f1d1b' });
  y += 4.0;
  const xEst = cx + 1;
  const xMod = cx + cw - 36;
  const xPro = cx + cw - 17;
  const xDif = cx + cw - 1;

  hojaInfo.colorRelleno('#f5f4f0');
  hojaInfo.rect(cx, y - 2.8, cw, 4.4, 'f');
  hojaInfo.texto(t('pdf.colEstancia'), xEst, y + 0.3, { fuente: 'negrita', tam: 6.8, color: '#66615b' });
  hojaInfo.texto(t('pdf.colModelo'), xMod, y + 0.3, { fuente: 'negrita', tam: 6.8, color: '#66615b', alinear: 'der' });
  hojaInfo.texto(t('pdf.colPromotor'), xPro, y + 0.3, { fuente: 'negrita', tam: 6.8, color: '#66615b', alinear: 'der' });
  hojaInfo.texto(t('pdf.colDif'), xDif, y + 0.3, { fuente: 'negrita', tam: 6.8, color: '#66615b', alinear: 'der' });
  y += 4.8;

  const pasoFila = 3.9;
  const offsetSep = 1.25; // centrado entre la línea base (y) y el techo de mayúsculas de la siguiente fila (y + 3.9 - 1.72)
  sup.filas.forEach((fila, idx) => {
    const etiq = [fila.numero, fila.nombre].filter(Boolean).join('. ');
    hojaInfo.texto(etiq, xEst, y, { fuente: 'regular', tam: 7.0, color: '#1f1d1b' });
    hojaInfo.texto(num(fila.modelo, 2), xMod, y, { fuente: 'mono', tam: 7.0, color: '#1f1d1b', alinear: 'der' });
    hojaInfo.texto(fila.m2 ? num(fila.m2, 2) : '—', xPro, y, { fuente: 'mono', tam: 7.0, color: '#66615b', alinear: 'der' });
    const difTxt = formatearDiferencia(fila.diferencia);
    hojaInfo.texto(difTxt, xDif, y, { fuente: 'mono', tam: 6.8, color: Math.abs(fila.diferencia) > 0.15 ? '#9c4a2b' : '#66615b', alinear: 'der' });
    if (idx < sup.filas.length - 1) {
      hojaInfo.colorTrazo('#ebe8e1');
      hojaInfo.grosor(0.12);
      hojaInfo.linea(cx, y + offsetSep, cx + cw, y + offsetSep);
    }
    y += pasoFila;
  });

  // Totales (línea gruesa centrada entre la última fila y la fila de totales)
  const ySepTotal = y - pasoFila + offsetSep;
  hojaInfo.colorTrazo('#1f1d1b');
  hojaInfo.grosor(0.24);
  hojaInfo.linea(cx, ySepTotal, cx + cw, ySepTotal);
  y = ySepTotal + 3.1;
  hojaInfo.texto(t('pdf.totalInterior'), xEst, y, { fuente: 'negrita', tam: 7.2, color: '#1f1d1b' });
  hojaInfo.texto(num(sup.totalInterior, 2), xMod, y, { fuente: 'mono', tam: 7.2, color: '#1f1d1b', alinear: 'der' });
  hojaInfo.texto(num(sup.totalTabla, 2), xPro, y, { fuente: 'mono', tam: 7.2, color: '#1f1d1b', alinear: 'der' });
  const difTot = sup.totalInterior - sup.totalTabla;
  hojaInfo.texto(formatearDiferencia(difTot), xDif, y, { fuente: 'mono', tam: 7.0, color: '#1f1d1b', alinear: 'der' });
  y += 3.9;

  if (piso.datos.tabla?.construida) {
    hojaInfo.texto(t('pdf.construida'), xEst, y, { fuente: 'regular', tam: 6.8, color: '#66615b' });
    hojaInfo.texto(`${num(piso.datos.tabla.construida, 2)} m²`, xPro, y, { fuente: 'mono', tam: 6.8, color: '#66615b', alinear: 'der' });
    y += 3.8;
  }

  // Notas del cuadro de superficies procedentes de piso.superficies()
  const notasSup = sup.filas.filter((fila) => fila.nota);
  if (notasSup.length) {
    y += 0.6;
    for (const fila of notasSup) {
      const lins = envolverTexto([fila.numero, fila.nota].filter(Boolean).join('. '), 'regular', 6.0, cw - 2);
      for (const lin of lins) {
        hojaInfo.texto(lin, cx + 1, y, { fuente: 'regular', tam: 6.0, color: '#66615b' });
        y += 2.65;
      }
      y += 0.45;
    }
    y += 2.2;
  } else {
    y += 1.6;
  }

  // 4. Alturas libres
  hojaInfo.texto(t('pdf.alturas'), cx, y, { fuente: 'negrita', tam: 8.5, color: '#1f1d1b' });
  y += 3.9;
  for (const a of alturas) {
    const desc = envolverTexto(a.espacios.join(', '), 'regular', 6.7, cw - 24);
    hojaInfo.texto(`${num(a.z, 2)} m`, cx + 1, y, { fuente: 'mono', tam: 7.1, color: '#1f1d1b' });
    hojaInfo.texto(`±${cmMargen(a.margen)} cm`, cx + 13.5, y, { fuente: 'mono', tam: 6.3, color: '#66615b' });
    for (let i = 0; i < desc.length; i++) {
      hojaInfo.texto(desc[i], cx + 24, y + i * 2.95, { fuente: 'regular', tam: 6.7, color: '#1f1d1b' });
    }
    y += Math.max(3.6, desc.length * 2.95 + 0.9);
  }
  y += 2.0;

  // 5. Leyenda de fiabilidad y grafismo
  hojaInfo.texto(t('pdf.fiabilidad'), cx, y, { fuente: 'negrita', tam: 8.5, color: '#1f1d1b' });
  y += 3.9;
  const leyFuentes = [
    ['foto', '#2f6b4f', piso.datos.fuentes.foto?.margen ?? 0.03],
    ['plano', '#2c5b86', piso.datos.fuentes.plano?.margen ?? 0.04],
    ['supuesto', '#a5620c', piso.datos.fuentes.supuesto?.margen ?? 0.1],
  ];
  for (const [clave, hex, mrg] of leyFuentes) {
    hojaInfo.colorRelleno(hex);
    hojaInfo.rect(cx + 1, y - 2.2, 3.0, 2.3, 'f');
    hojaInfo.texto(t(`pdf.fuente.${clave}`), cx + 6, y, { fuente: 'negrita', tam: 6.9, color: '#1f1d1b' });
    hojaInfo.texto(`±${cmMargen(mrg)} cm`, cx + cw - 1, y, { fuente: 'mono', tam: 6.7, color: hex, alinear: 'der' });
    y += 3.6;
  }
  const margenPlano = piso.datos.fuentes.plano.margen;
  hojaInfo.texto(t('pdf.fiabilidadNota', { punto: cmMargen(margenPlano), distancia: cmMargen(Math.hypot(margenPlano, margenPlano)) }), cx + 1, y, { fuente: 'regular', tam: 6.3, color: '#66615b' });
  y += 3.4;

  y += 1.2;
  hojaInfo.colorRelleno('#2a2724');
  hojaInfo.rect(cx + 1, y - 2.0, 6, 1.9, 'f');
  hojaInfo.texto(t('pdf.leyendaMuro'), cx + 8.5, y, { fuente: 'regular', tam: 6.7, color: '#66615b' });
  hojaInfo.colorRelleno('#57524b');
  hojaInfo.rect(cx + 38, y - 2.0, 6, 1.9, 'f');
  hojaInfo.texto(t('pdf.leyendaTabique'), cx + 45.5, y, { fuente: 'regular', tam: 6.7, color: '#66615b' });
  hojaInfo.guardar();
  hojaInfo.colorTrazo('#8c867e');
  hojaInfo.grosor(0.28);
  hojaInfo.discontinua([1.6, 1.0]);
  hojaInfo.linea(cx + 72, y - 1.0, cx + 80, y - 1.0);
  hojaInfo.restaurar();
  hojaInfo.texto(t('pdf.leyendaFalsoTecho'), cx + 81.5, y, { fuente: 'regular', tam: 6.7, color: '#66615b' });
  if (reforma) {
    y += 3.9;
    hojaInfo.guardar();
    hojaInfo.colorTrazo('#9c4a2b');
    hojaInfo.grosor(0.18);
    hojaInfo.discontinua([1.4, 0.9]);
    hojaInfo.rect(cx + 1, y - 2.0, 6, 1.9, 'S');
    hojaInfo.discontinua([]);
    hojaInfo.grosor(0.3);
    hojaInfo.rect(cx + 38, y - 2.0, 6, 1.9, 'S');
    hojaInfo.restaurar();
    hojaInfo.texto(t('pdf.leyendaQuita'), cx + 8.5, y, { fuente: 'regular', tam: 6.7, color: '#66615b' });
    hojaInfo.texto(t('pdf.leyendaPone'), cx + 45.5, y, { fuente: 'regular', tam: 6.7, color: '#66615b' });
  }
  y += 5.4;

  // 6. Notas de la propuesta y medidas (en Hoja 1 si caben; si no, pasan a Hoja 2+)
  const yLimiteHoja1 = hojaInfo.altoMm - 16;
  const lineasNotasCartela = prop.notas ? envolverParrafos(prop.notas, 'regular', 6.9, cw - 5) : [];
  const altoNotasCartela = altoBloqueNotas(lineasNotasCartela, { pasoLinea: 3.05, pasoVacio: 1.8 });
  const altoMedCartela = altoTablaMedidas(piso, medidasValidas, cw);

  const crearHojaExtra = (subtituloHoja) => {
    const h = new HojaPdf();
    h.colorTrazo('#1f1d1b');
    h.grosor(0.35);
    h.rect(10, 10, 400, 277, 'S');
    h.texto(`${piso.datos.proyecto.nombre} — ${subtituloHoja}`, 18, 22, { fuente: 'negrita', tam: 12.5, color: '#1f1d1b' });
    h.colorTrazo('#1f1d1b');
    h.grosor(0.3);
    h.linea(18, 26, 402, 26);
    h.texto(`${t('aviso.titulo')} — ${t('aviso.corto')}`, 18, 280, { fuente: 'negrita', tam: 7.5, color: '#9c4a2b' });
    hojas.push(h);
    return h;
  };

  // La explicación de la reforma va siempre justo detrás del plano y su cartela; notas y medidas, después.
  if (reforma) dibujarQueCambia(crearHojaExtra(reforma), piso.datos.reforma);
  const hojaResto = hojas.length + 1;

  const notasEnHojaExtra = [];
  let medidasEnHojaExtra = false;

  if (cabeConCartela) {
    const notasCortas = lineasNotasCartela.length <= 8;
    const cabenNotasYMedidas =
      notasCortas && medidasValidas.length <= 4 && y + altoNotasCartela + altoMedCartela <= yLimiteHoja1;
    const cabenSoloNotas =
      notasCortas && lineasNotasCartela.length > 0 && y + altoNotasCartela + 10 <= yLimiteHoja1;

    if (cabenNotasYMedidas) {
      if (lineasNotasCartela.length) {
        const rN = dibujarBloqueNotas(hojaInfo, lineasNotasCartela, 0, cx, y, cw, yLimiteHoja1, {
          tam: 6.9, pasoLinea: 3.05, pasoVacio: 1.8,
        });
        y = rN.yFinal;
      }
      dibujarTablaMedidas(hojaInfo, piso, medidasValidas, cx, y, cw, { yMax: yLimiteHoja1 });
    } else if (cabenSoloNotas) {
      const rN = dibujarBloqueNotas(hojaInfo, lineasNotasCartela, 0, cx, y, cw, yLimiteHoja1, {
        tam: 6.9, pasoLinea: 3.05, pasoVacio: 1.8,
      });
      y = rN.yFinal;
      hojaInfo.texto(t('pdf.medidas'), cx, y, { fuente: 'negrita', tam: 8.5, color: '#1f1d1b' });
      hojaInfo.texto(t('pdf.verHoja', { hoja: hojaResto }), cx, y + 4.0, { fuente: 'regular', tam: 7.2, color: '#9c4a2b' });
      medidasEnHojaExtra = true;
    } else {
      if (lineasNotasCartela.length) {
        notasEnHojaExtra.push(...envolverParrafos(prop.notas, 'regular', 8.5, medidasValidas.length ? 176 : 220));
        hojaInfo.texto(t('pdf.notasPropuesta'), cx, y, { fuente: 'negrita', tam: 8.5, color: '#1f1d1b' });
        hojaInfo.texto(t('pdf.verHoja', { hoja: hojaResto }), cx, y + 4.0, { fuente: 'regular', tam: 7.2, color: '#9c4a2b' });
        y += 9.5;
      }
      if (medidasValidas.length <= 4 && y + altoMedCartela <= yLimiteHoja1) {
        dibujarTablaMedidas(hojaInfo, piso, medidasValidas, cx, y, cw, { yMax: yLimiteHoja1 });
      } else {
        hojaInfo.texto(t('pdf.medidas'), cx, y, { fuente: 'negrita', tam: 8.5, color: '#1f1d1b' });
        hojaInfo.texto(t('pdf.verHoja', { hoja: hojaResto }), cx, y + 4.0, { fuente: 'regular', tam: 7.2, color: '#9c4a2b' });
        medidasEnHojaExtra = true;
      }
    }

    if (notasEnHojaExtra.length || medidasEnHojaExtra) {
      const subHoja2 = prop.hayPropuesta && prop.nombre
        ? `${t('pdf.propuesta')}: ${prop.nombre}`
        : (medidasEnHojaExtra ? t('pdf.medidas') : t('pdf.notasPropuesta'));
      const hoja2 = crearHojaExtra(subHoja2);

      let idxNota = 0;
      let idxMed = 0;
      if (notasEnHojaExtra.length && medidasEnHojaExtra) {
        const rN = dibujarBloqueNotas(hoja2, notasEnHojaExtra, 0, 18, 35, 182, 272, {
          tam: 8.5, pasoLinea: 4.1, pasoVacio: 2.4,
        });
        idxNota = rN.siguienteIdx;
        const rM = dibujarTablaMedidas(hoja2, piso, medidasValidas, 212, 35, 190, {
          inicioIdx: 0, yMax: 272, tam: 7.4,
        });
        idxMed = rM.siguienteIdx;
      } else if (notasEnHojaExtra.length) {
        const rN = dibujarBloqueNotas(hoja2, notasEnHojaExtra, 0, 18, 35, 226, 272, {
          tam: 8.5, pasoLinea: 4.1, pasoVacio: 2.4,
        });
        idxNota = rN.siguienteIdx;
      } else if (medidasEnHojaExtra) {
        const rM = dibujarTablaMedidas(hoja2, piso, medidasValidas, 18, 35, 384, {
          inicioIdx: 0, yMax: 272, tam: 7.4,
        });
        idxMed = rM.siguienteIdx;
      }

      // Paginación adicional si notas o medidas superan la Hoja 2
      while (idxNota < notasEnHojaExtra.length || (medidasEnHojaExtra && idxMed < medidasValidas.length)) {
        const hSig = crearHojaExtra(subHoja2);
        let ySig = 35;
        if (idxNota < notasEnHojaExtra.length) {
          const rN = dibujarBloqueNotas(hSig, notasEnHojaExtra, idxNota, 18, ySig, 226, 272, {
            tam: 8.5, pasoLinea: 4.1, pasoVacio: 2.4, mostrarTitulo: false,
          });
          idxNota = rN.siguienteIdx;
          ySig = rN.yFinal + 4;
        }
        if (medidasEnHojaExtra && idxMed < medidasValidas.length) {
          const rM = dibujarTablaMedidas(hSig, piso, medidasValidas, 18, ySig, 384, {
            inicioIdx: idxMed, yMax: 272, mostrarTitulo: idxMed === 0, tam: 7.4,
          });
          idxMed = rM.siguienteIdx;
        }
      }
    }
  } else {
    // Planta muy grande: cartela ya está en Hoja 2 (col izq); notas y medidas en col derecha
    let yDer = 18;
    const notasDer = prop.notas ? envolverParrafos(prop.notas, 'regular', 7.6, 184) : [];
    let idxNota = 0;
    if (notasDer.length) {
      const rN = dibujarBloqueNotas(hojaInfo, notasDer, 0, 212, yDer, 190, 272, {
        tam: 7.6, pasoLinea: 3.6, pasoVacio: 2.1,
      });
      idxNota = rN.siguienteIdx;
      yDer = rN.yFinal;
    }
    let idxMed = 0;
    if (yDer + 24 <= 272) {
      const rM = dibujarTablaMedidas(hojaInfo, piso, medidasValidas, 212, yDer, 190, {
        inicioIdx: 0, yMax: 272,
      });
      idxMed = rM.siguienteIdx;
    }
    const subExtra = prop.hayPropuesta && prop.nombre
      ? `${t('pdf.propuesta')}: ${prop.nombre}`
      : t('pdf.medidas');
    while (idxNota < notasDer.length || idxMed < medidasValidas.length) {
      const hSig = crearHojaExtra(subExtra);
      let ySig = 35;
      if (idxNota < notasDer.length) {
        const rN = dibujarBloqueNotas(hSig, notasDer, idxNota, 18, ySig, 226, 272, {
          tam: 8.5, pasoLinea: 4.1, pasoVacio: 2.4, mostrarTitulo: false,
        });
        idxNota = rN.siguienteIdx;
        ySig = rN.yFinal + 4;
      }
      if (idxMed < medidasValidas.length) {
        const rM = dibujarTablaMedidas(hSig, piso, medidasValidas, 18, ySig, 384, {
          inicioIdx: idxMed, yMax: 272, mostrarTitulo: idxMed === 0, tam: 7.4,
        });
        idxMed = rM.siguienteIdx;
      }
    }
  }

  // Escribir numeración exacta "Hoja X de N" en la cartela y en cada hoja extra
  const totalHojas = hojas.length;
  const lineaMeta = `${t('pdf.fecha')}: ${fechaTexto}  ·  ${muebles ? t('pdf.conMuebles') : t('pdf.sinMuebles')}  ·  ${t('pdf.hoja', { actual: cabeConCartela ? 1 : 2, total: totalHojas })}`;
  hojaInfo.texto(lineaMeta, cx, yMeta, { fuente: 'mono', tam: 6.8, color: '#66615b' });
  const primerExtra = cabeConCartela ? 1 : 2;
  for (let i = primerExtra; i < hojas.length; i++) {
    hojas[i].texto(`${t('pdf.fecha')}: ${fechaTexto}  ·  ${t('pdf.hoja', { actual: i + 1, total: totalHojas })}`, 402, 22, {
      fuente: 'mono', tam: 7.5, color: '#66615b', alinear: 'der',
    });
  }

  const sufijoTitulo = [reforma, prop.hayPropuesta && prop.nombre].filter(Boolean).join(' — ') || t('pdf.estadoActual');
  const tituloPdf = `${piso.datos.proyecto.nombre} — ${sufijoTitulo}`;
  return compilarDocumentoPdf(hojas, tituloPdf);
}
