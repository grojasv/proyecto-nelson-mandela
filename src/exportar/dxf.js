// Exportador DXF (AC1021 / R2007 UTF-8) en metros a escala real 1:1 ($INSUNITS = 6).
// Ejes DXF según docs/CONTRATOS.md: (x, -y). Sin metadatos personales ni rutas locales.
// Produce muros cerrados (LWPOLYLINE), huecos, arcos de puerta, falsos techos, símbolos y cotas DIMENSION reales.
import { num } from '../nucleo/piso.js';
import textosExp from '../i18n/es/exportar.js';
import {
  cajaPiso,
  solidosEnCorte,
  geometriaHueco,
  cotasInterioresEspacio,
  cotasExteriores,
} from '../plano/geometria.js';
import { puntoEtiquetaEspacio } from '../plano/dibujo.js';

const t = (clave, datos = {}) =>
  (textosExp[clave] ?? clave).replace(/\{(\w+)\}/g, (_, k) => datos[k] ?? `{${k}}`);

const n = (v) => {
  const r = Math.abs(v) < 1e-9 ? 0 : v;
  return Number(r.toFixed(6));
};

// Transformación de coordenadas del plano (y hacia abajo) a CAD (y hacia arriba)
const cadY = (y) => -y;

/** Genera pares código/valor en formato DXF. */
class EscritorDxf {
  constructor() {
    this.lineas = [];
    this.siguienteHandle = 0x100;
  }
  handle() {
    return (this.siguienteHandle++).toString(16).toUpperCase();
  }
  par(codigo, valor) {
    this.lineas.push(String(codigo), String(valor));
  }
  texto() {
    return this.lineas.join('\n') + '\n';
  }
}

function emitirLinea(w, capa, x0, y0, x1, y1, handlePropietario, { color = null, tipoLinea = null } = {}) {
  w.par(0, 'LINE');
  w.par(5, w.handle());
  w.par(330, handlePropietario);
  w.par(100, 'AcDbEntity');
  w.par(8, capa);
  if (tipoLinea) w.par(6, tipoLinea);
  if (color !== null) w.par(62, color);
  w.par(100, 'AcDbLine');
  w.par(10, n(x0)); w.par(20, n(y0)); w.par(30, 0);
  w.par(11, n(x1)); w.par(21, n(y1)); w.par(31, 0);
}

function emitirPolilinea(w, capa, puntos, handlePropietario, { cerrada = true, color = null, tipoLinea = null } = {}) {
  w.par(0, 'LWPOLYLINE');
  w.par(5, w.handle());
  w.par(330, handlePropietario);
  w.par(100, 'AcDbEntity');
  w.par(8, capa);
  if (tipoLinea) w.par(6, tipoLinea);
  if (color !== null) w.par(62, color);
  w.par(100, 'AcDbPolyline');
  w.par(90, puntos.length);
  w.par(70, cerrada ? 1 : 0);
  for (const [x, y] of puntos) {
    w.par(10, n(x));
    w.par(20, n(y));
  }
}

function emitirRectangulo(w, capa, x0, y0, x1, y1, handlePropietario, opts = {}) {
  emitirPolilinea(w, capa, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], handlePropietario, { cerrada: true, ...opts });
}

function emitirCirculo(w, capa, cx, cy, radio, handlePropietario, { color = null } = {}) {
  w.par(0, 'CIRCLE');
  w.par(5, w.handle());
  w.par(330, handlePropietario);
  w.par(100, 'AcDbEntity');
  w.par(8, capa);
  if (color !== null) w.par(62, color);
  w.par(100, 'AcDbCircle');
  w.par(10, n(cx)); w.par(20, n(cy)); w.par(30, 0);
  w.par(40, n(radio));
}

function emitirArco(w, capa, cx, cy, radio, angIniDeg, angFinDeg, handlePropietario, { color = null, tipoLinea = null } = {}) {
  w.par(0, 'ARC');
  w.par(5, w.handle());
  w.par(330, handlePropietario);
  w.par(100, 'AcDbEntity');
  w.par(8, capa);
  if (tipoLinea) w.par(6, tipoLinea);
  if (color !== null) w.par(62, color);
  w.par(100, 'AcDbCircle');
  w.par(10, n(cx)); w.par(20, n(cy)); w.par(30, 0);
  w.par(40, n(radio));
  w.par(100, 'AcDbArc');
  w.par(50, n(angIniDeg));
  w.par(51, n(angFinDeg));
}

function emitirTexto(w, capa, x, y, altura, contenido, handlePropietario, {
  rotacion = 0,
  hAlign = 0, // 0 izq, 1 centro, 2 der
  vAlign = 0, // 0 línea base, 2 medio
  color = null,
} = {}) {
  const limpio = String(contenido ?? '').replace(/[\r\n]+/g, ' ');
  w.par(0, 'TEXT');
  w.par(5, w.handle());
  w.par(330, handlePropietario);
  w.par(100, 'AcDbEntity');
  w.par(8, capa);
  if (color !== null) w.par(62, color);
  w.par(100, 'AcDbText');
  w.par(10, n(x)); w.par(20, n(y)); w.par(30, 0);
  w.par(40, n(altura));
  w.par(1, limpio);
  if (rotacion) w.par(50, n(rotacion));
  w.par(7, 'STANDARD');
  if (hAlign !== 0 || vAlign !== 0) {
    w.par(72, hAlign);
    w.par(11, n(x)); w.par(21, n(y)); w.par(31, 0);
  }
  w.par(100, 'AcDbText');
  if (vAlign !== 0) w.par(73, vAlign);
}

/** Emite las entidades de equipamiento en CAD (x, -y) con símbolos reconocibles. */
function emitirEquipamientoCad(w, q, hMS) {
  const [x0, y0, x1, y1] = q.caja;
  const cy0 = cadY(y1), cy1 = cadY(y0); // cy0 < cy1
  const cx = (x0 + x1) / 2, cy = (cy0 + cy1) / 2;
  const ancho = x1 - x0, alto = cy1 - cy0;
  const capa = (q.tipo === 'murete' || q.tipo === 'barandilla' || q.tipo === 'losa') ? 'HUECOS' : 'COCINA_Y_BANOS';

  if (q.tipo === 'frente' || q.tipo === 'espejo' || q.tipo === 'muebleBajo') return;

  if (q.tipo === 'muebleAlto') {
    emitirRectangulo(w, capa, x0, cy0, x1, cy1, hMS, { tipoLinea: 'DASHED' });
    return;
  }
  if (q.tipo === 'columna') {
    emitirRectangulo(w, capa, x0, cy0, x1, cy1, hMS);
    emitirLinea(w, capa, x0, cy0, x1, cy1, hMS);
    emitirLinea(w, capa, x1, cy0, x0, cy1, hMS);
    return;
  }
  if (q.tipo === 'huecoAparato') {
    emitirRectangulo(w, capa, x0 + 0.02, cy0 + 0.02, x1 - 0.02, cy1 - 0.02, hMS, { tipoLinea: 'DASHED' });
    return;
  }
  if (q.tipo === 'placa') {
    emitirRectangulo(w, capa, x0, cy0, x1, cy1, hMS);
    const rx1 = x0 + ancho * 0.28, rx2 = x0 + ancho * 0.72;
    const ry1 = cy0 + alto * 0.30, ry2 = cy0 + alto * 0.70;
    const rG = Math.min(ancho, alto) * 0.17, rP = Math.min(ancho, alto) * 0.13;
    emitirCirculo(w, capa, rx1, ry1, rG, hMS);
    emitirCirculo(w, capa, rx2, ry1, rP, hMS);
    emitirCirculo(w, capa, rx1, ry2, rP, hMS);
    emitirCirculo(w, capa, rx2, ry2, rG, hMS);
    return;
  }
  if (q.tipo === 'fregadero') {
    emitirRectangulo(w, capa, x0, cy0, x1, cy1, hMS);
    emitirRectangulo(w, capa, x0 + 0.04, cy0 + 0.04, x1 - 0.04, cy1 - 0.04, hMS);
    emitirCirculo(w, capa, cx, cy, 0.026, hMS);
    return;
  }
  if (q.tipo === 'grifo') {
    emitirCirculo(w, capa, cx, cy0 + 0.02, 0.02, hMS);
    emitirLinea(w, capa, cx, cy0 + 0.02, cx, cy1 + 0.04, hMS);
    return;
  }
  if (q.tipo === 'lavabo') {
    emitirRectangulo(w, capa, x0, cy0, x1, cy1, hMS);
    const r = Math.min(ancho, alto) * 0.32;
    emitirCirculo(w, capa, cx, cy, r, hMS);
    emitirCirculo(w, capa, cx, cy, 0.022, hMS);
    return;
  }
  if (q.tipo === 'inodoro') {
    const fDir = q.frente ?? 'norte';
    if (fDir === 'oeste' || fDir === 'este') {
      const cisW = Math.min(0.18, ancho * 0.28);
      const cisX = fDir === 'oeste' ? x1 - cisW : x0;
      const tazaX = fDir === 'oeste' ? x0 + (ancho - cisW) * 0.5 : x0 + cisW + (ancho - cisW) * 0.5;
      emitirRectangulo(w, capa, cisX, cy0 + 0.02, cisX + cisW, cy1 - 0.02, hMS);
      emitirCirculo(w, capa, tazaX, cy, Math.min(alto * 0.44, (ancho - cisW) * 0.48), hMS);
    } else {
      const cisH = Math.min(0.18, alto * 0.28);
      // En CAD, norte (-y plano) = +Y CAD (arriba); sur (+y plano) = -Y CAD (abajo)
      const cisY = fDir === 'norte' ? cy0 : cy1 - cisH;
      const tazaY = fDir === 'norte' ? cy0 + cisH + (alto - cisH) * 0.5 : cy0 + (alto - cisH) * 0.5;
      emitirRectangulo(w, capa, x0 + 0.02, cisY, x1 - 0.02, cisY + cisH, hMS);
      emitirCirculo(w, capa, cx, tazaY, Math.min(ancho * 0.44, (alto - cisH) * 0.48), hMS);
    }
    return;
  }
  if (q.tipo === 'platoDucha') {
    emitirRectangulo(w, capa, x0, cy0, x1, cy1, hMS);
    const ins = 0.04;
    emitirRectangulo(w, capa, x0 + ins, cy0 + ins, x1 - ins, cy1 - ins, hMS);
    const dx = q.desague === 'este' ? x1 - 0.20 : q.desague === 'oeste' ? x0 + 0.20 : cx;
    const dy = q.desague === 'sur' ? cy0 + 0.20 : q.desague === 'norte' ? cy1 - 0.20 : cy;
    emitirLinea(w, capa, x0 + ins, cy0 + ins, dx, dy, hMS);
    emitirLinea(w, capa, x1 - ins, cy0 + ins, dx, dy, hMS);
    emitirLinea(w, capa, x1 - ins, cy1 - ins, dx, dy, hMS);
    emitirLinea(w, capa, x0 + ins, cy1 - ins, dx, dy, hMS);
    emitirCirculo(w, capa, dx, dy, 0.04, hMS);
    return;
  }
  if (q.tipo === 'columnaDucha') {
    emitirCirculo(w, capa, cx, cy, 0.05, hMS);
    return;
  }
  if (q.tipo === 'armarioEmpotrado') {
    emitirRectangulo(w, capa, x0, cy0, x1, cy1, hMS);
    if (ancho >= alto) emitirLinea(w, capa, x0 + 0.06, cy, x1 - 0.06, cy, hMS, { tipoLinea: 'DASHED' });
    else emitirLinea(w, capa, cx, cy0 + 0.06, cx, cy1 - 0.06, hMS, { tipoLinea: 'DASHED' });
    return;
  }
  emitirRectangulo(w, capa, x0, cy0, x1, cy1, hMS);
}

/** Emite un mueble en CAD (x, -y) con símbolo reconocible. */
function emitirMuebleCad(w, m, hMS) {
  const [x0, y0, x1, y1] = m.caja;
  const cy0 = cadY(y1), cy1 = cadY(y0);
  const cx = (x0 + x1) / 2, cy = (cy0 + cy1) / 2;
  const ancho = x1 - x0, alto = cy1 - cy0;
  const dir = m.frente ?? 'norte';

  if (m.tipo === 'planta') {
    const r = Math.min(ancho, alto) * 0.46;
    emitirCirculo(w, 'MUEBLES', cx, cy, r, hMS);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      emitirLinea(w, 'MUEBLES', cx, cy, cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.85, hMS);
    }
    return;
  }

  emitirRectangulo(w, 'MUEBLES', x0, cy0, x1, cy1, hMS);

  if (m.tipo === 'cama') {
    const cab = 0.08;
    if (dir === 'oeste' || dir === 'este') {
      const xCab = dir === 'oeste' ? x1 - cab : x0 + cab;
      emitirLinea(w, 'MUEBLES', xCab, cy0, xCab, cy1, hMS);
      const xDob = dir === 'oeste' ? x1 - ancho * 0.34 : x0 + ancho * 0.34;
      emitirLinea(w, 'MUEBLES', xDob, cy0, xDob, cy1, hMS);
    } else {
      const yCab = dir === 'norte' ? cy0 + cab : cy1 - cab;
      emitirLinea(w, 'MUEBLES', x0, yCab, x1, yCab, hMS);
    }
  } else if (m.tipo === 'sofa') {
    const resp = 0.18;
    if (dir === 'este' || dir === 'oeste') {
      const xR = dir === 'este' ? x0 + resp : x1 - resp;
      emitirLinea(w, 'MUEBLES', xR, cy0, xR, cy1, hMS);
    } else {
      const yR = dir === 'sur' ? cy1 - resp : cy0 + resp;
      emitirLinea(w, 'MUEBLES', x0, yR, x1, yR, hMS);
    }
  } else if (m.tipo === 'armario') {
    emitirLinea(w, 'MUEBLES', x0, cy0, x1, cy1, hMS);
    emitirLinea(w, 'MUEBLES', x1, cy0, x0, cy1, hMS);
  } else if (m.tipo === 'alfombra') {
    emitirRectangulo(w, 'MUEBLES', x0 + 0.07, cy0 + 0.07, x1 - 0.07, cy1 - 0.07, hMS, { tipoLinea: 'DASHED' });
  }
}

/**
 * Recolecta las cotas DIMENSION (interiores + exteriores) en coordenadas CAD (x, -y)
 * para construir sus bloques *D1..*Dn y las entidades DIMENSION reales en COTAS.
 */
function construirCotasDxf(piso) {
  const cotas = [];

  // Cotas interiores por estancia
  for (const e of piso.datos.espacios) {
    if (e.parteDe) continue;
    const ci = cotasInterioresEspacio(e);
    for (const c of [ci.horizontal, ci.vertical]) {
      if (c.metros < 0.7) continue;
      cotas.push({
        p1: [c.p0[0], cadY(c.p0[1])],
        p2: [c.p1[0], cadY(c.p1[1])],
        pos: c.eje === 'x'
          ? [(c.p0[0] + c.p1[0]) / 2, cadY(c.p0[1])]
          : [c.p0[0], (cadY(c.p0[1]) + cadY(c.p1[1])) / 2],
        metros: c.metros,
        eje: c.eje,
        interior: true,
      });
    }
  }

  // Cotas exteriores: ancho total, fondo total y cadena de huecos norte
  const ext = cotasExteriores(piso);
  const [mx0, my0, mx1, my1] = ext.envolventeMuros;
  const [, allMinY, , allMaxY] = ext.envolventeTotal;
  const yNorteCad = cadY(allMinY) + 0.65;
  const yNorteExt = cadY(allMinY) + 1.15;
  const xOesteExt = mx0 - 0.65;

  // Ancho total arriba
  cotas.push({
    p1: [mx0, cadY(my0)],
    p2: [mx1, cadY(my0)],
    pos: [(mx0 + mx1) / 2, yNorteExt],
    metros: mx1 - mx0,
    eje: 'x',
    interior: false,
  });

  // Cadena de huecos de fachada superior
  for (const [a, b] of ext.cadenaNorte) {
    if (b - a < 0.15) continue;
    cotas.push({
      p1: [a, cadY(my0)],
      p2: [b, cadY(my0)],
      pos: [(a + b) / 2, yNorteCad],
      metros: b - a,
      eje: 'x',
      interior: false,
    });
  }

  // Fondo total de muros al oeste
  cotas.push({
    p1: [mx0, cadY(my1)],
    p2: [mx0, cadY(my0)],
    pos: [xOesteExt, (cadY(my0) + cadY(my1)) / 2],
    metros: my1 - my0,
    eje: 'y',
    interior: false,
  });

  // Fondo total incluyendo terraza si sobresale
  if (allMinY < my0 - 0.1) {
    cotas.push({
      p1: [mx0, cadY(allMaxY)],
      p2: [mx0, cadY(allMinY)],
      pos: [xOesteExt - 0.50, (cadY(allMinY) + cadY(allMaxY)) / 2],
      metros: allMaxY - allMinY,
      eje: 'y',
      interior: false,
    });
  }

  return cotas;
}

/** Emite las entidades geométricas dentro del bloque anónimo *Dn de una cota DIMENSION. */
function emitirContenidoBloqueCota(w, c, handleBloque) {
  const [x1, y1] = c.p1;
  const [x2, y2] = c.p2;
  const [px, py] = c.pos;
  const tk = 0.055;
  const textoCota = num(c.metros, 2);

  if (c.eje === 'x') {
    const yl = py;
    if (!c.interior) {
      const signo = yl >= y1 ? 1 : -1;
      emitirLinea(w, 'COTAS', x1, y1 + signo * 0.06, x1, yl + signo * 0.08, handleBloque);
      emitirLinea(w, 'COTAS', x2, y2 + signo * 0.06, x2, yl + signo * 0.08, handleBloque);
    }
    emitirLinea(w, 'COTAS', x1, yl, x2, yl, handleBloque);
    emitirLinea(w, 'COTAS', x1 - tk, yl - tk, x1 + tk, yl + tk, handleBloque);
    emitirLinea(w, 'COTAS', x2 - tk, yl - tk, x2 + tk, yl + tk, handleBloque);
    emitirTexto(w, 'COTAS', (x1 + x2) / 2, yl + 0.06, 0.13, textoCota, handleBloque, { hAlign: 1 });
  } else {
    const xl = px;
    if (!c.interior) {
      const signo = xl <= x1 ? -1 : 1;
      emitirLinea(w, 'COTAS', x1 + signo * 0.06, y1, xl + signo * 0.08, y1, handleBloque);
      emitirLinea(w, 'COTAS', x2 + signo * 0.06, y2, xl + signo * 0.08, y2, handleBloque);
    }
    emitirLinea(w, 'COTAS', xl, y1, xl, y2, handleBloque);
    emitirLinea(w, 'COTAS', xl - tk, y1 - tk, xl + tk, y1 + tk, handleBloque);
    emitirLinea(w, 'COTAS', xl - tk, y2 - tk, xl + tk, y2 + tk, handleBloque);
    emitirTexto(w, 'COTAS', xl - 0.06, (y1 + y2) / 2, 0.13, textoCota, handleBloque, { rotacion: 90, hAlign: 1 });
  }
}

/**
 * Exporta el piso en formato DXF (metros, escala real 1:1, $INSUNITS = 6).
 * Contrato: exportarDXF(piso, { muebles, medidas }) → string
 */
export function exportarDXF(piso, { muebles = false, medidas = [] } = {}) {
  const w = new EscritorDxf();
  const [minX, minY, maxX, maxY] = cajaPiso(piso, { incluirMuebles: muebles });
  const cotas = construirCotasDxf(piso);

  // Reservar handles fijos para tablas, diccionario raíz y espacios
  const hDictRaiz = 'C';
  const hDictGrupo = 'D';
  const hTblVport = '8';
  const hTblLtype = '5';
  const hTblLayer = '2';
  const hTblStyle = '3';
  const hTblView = '6';
  const hTblUcs = '7';
  const hTblAppid = '9';
  const hTblDimstyle = 'A';
  const hTblBlockRec = '1';
  const hRecMS = '1F';
  const hRecPS = '1B';
  const hBloqueMS = '20';
  const hBloquePS = '1C';

  // Asignar registros y handles para cada bloque anónimo *D1..*Dn de las cotas
  const bloquesCota = cotas.map((c, idx) => ({
    nombre: `*D${idx + 1}`,
    hRec: w.handle(),
    hBloque: w.handle(),
    hEndblk: w.handle(),
    cota: c,
  }));

  // Calcular límites CAD incluyendo cotas y bloque de aviso
  const extMinX = minX - 1.5;
  const extMinY = cadY(maxY) - 2.6;
  const extMaxX = maxX + 1.5;
  const extMaxY = cadY(minY) + 1.8;

  // ==================== HEADER ====================
  w.par(0, 'SECTION');
  w.par(2, 'HEADER');
  w.par(9, '$ACADVER'); w.par(1, 'AC1021');
  w.par(9, '$DWGCODEPAGE'); w.par(3, 'ANSI_1252');
  w.par(9, '$INSBASE'); w.par(10, 0); w.par(20, 0); w.par(30, 0);
  w.par(9, '$EXTMIN'); w.par(10, n(extMinX)); w.par(20, n(extMinY)); w.par(30, 0);
  w.par(9, '$EXTMAX'); w.par(10, n(extMaxX)); w.par(20, n(extMaxY)); w.par(30, 0);
  w.par(9, '$LUNITS'); w.par(70, 2);
  w.par(9, '$LUPREC'); w.par(70, 3);
  w.par(9, '$INSUNITS'); w.par(70, 6); // 6 = Metros
  w.par(9, '$MEASUREMENT'); w.par(70, 1); // 1 = Métrico
  w.par(9, '$DIMSTYLE'); w.par(2, 'ARQ');
  w.par(9, '$TEXTSTYLE'); w.par(7, 'STANDARD');
  const idxHandseed = w.lineas.length + 3; // se actualizará al final con el último handle
  w.par(9, '$HANDSEED'); w.par(5, 'FFFF');
  w.par(0, 'ENDSEC');

  // ==================== CLASSES ====================
  w.par(0, 'SECTION');
  w.par(2, 'CLASSES');
  w.par(0, 'ENDSEC');

  // ==================== TABLES ====================
  w.par(0, 'SECTION');
  w.par(2, 'TABLES');

  // VPORT
  w.par(0, 'TABLE'); w.par(2, 'VPORT'); w.par(5, hTblVport); w.par(330, '0');
  w.par(100, 'AcDbSymbolTable'); w.par(70, 1);
  w.par(0, 'VPORT'); w.par(5, w.handle()); w.par(330, hTblVport);
  w.par(100, 'AcDbSymbolTableRecord'); w.par(100, 'AcDbViewportTableRecord');
  w.par(2, '*Active'); w.par(70, 0);
  w.par(10, 0); w.par(20, 0); w.par(11, 1); w.par(21, 1);
  w.par(12, n((extMinX + extMaxX) / 2)); w.par(22, n((extMinY + extMaxY) / 2));
  w.par(40, n(extMaxY - extMinY)); w.par(41, 1.5);
  w.par(0, 'ENDTAB');

  // LTYPE
  const ltypes = [
    { nombre: 'ByBlock', desc: '', pat: [] },
    { nombre: 'ByLayer', desc: '', pat: [] },
    { nombre: 'Continuous', desc: 'Linea continua', pat: [] },
    { nombre: 'DASHED', desc: 'Discontinua __ __ __', pat: [0.18, -0.10] },
  ];
  w.par(0, 'TABLE'); w.par(2, 'LTYPE'); w.par(5, hTblLtype); w.par(330, '0');
  w.par(100, 'AcDbSymbolTable'); w.par(70, ltypes.length);
  for (const lt of ltypes) {
    w.par(0, 'LTYPE'); w.par(5, w.handle()); w.par(330, hTblLtype);
    w.par(100, 'AcDbSymbolTableRecord'); w.par(100, 'AcDbLinetypeTableRecord');
    w.par(2, lt.nombre); w.par(70, 0); w.par(3, lt.desc); w.par(72, 65);
    w.par(73, lt.pat.length);
    w.par(40, n(lt.pat.reduce((a, v) => a + Math.abs(v), 0)));
    for (const seg of lt.pat) {
      w.par(49, n(seg));
      w.par(74, 0);
    }
  }
  w.par(0, 'ENDTAB');

  // LAYER
  const capas = [
    { nombre: '0', color: 7, lt: 'Continuous', lw: 18 },
    { nombre: 'MUROS', color: 7, lt: 'Continuous', lw: 35 },
    { nombre: 'PILARES', color: 7, lt: 'Continuous', lw: 50 },
    { nombre: 'HUECOS', color: 8, lt: 'Continuous', lw: 18 },
    { nombre: 'PUERTAS', color: 30, lt: 'Continuous', lw: 20 },
    { nombre: 'FALSO_TECHO', color: 8, lt: 'DASHED', lw: 15 },
    { nombre: 'COCINA_Y_BANOS', color: 4, lt: 'Continuous', lw: 18 },
    { nombre: 'MUEBLES', color: 9, lt: 'Continuous', lw: 13 },
    { nombre: 'TEXTOS', color: 7, lt: 'Continuous', lw: 18 },
    { nombre: 'COTAS', color: 5, lt: 'Continuous', lw: 15 },
    { nombre: 'MEDIDAS', color: 1, lt: 'Continuous', lw: 25 },
  ];
  w.par(0, 'TABLE'); w.par(2, 'LAYER'); w.par(5, hTblLayer); w.par(330, '0');
  w.par(100, 'AcDbSymbolTable'); w.par(70, capas.length);
  for (const c of capas) {
    w.par(0, 'LAYER'); w.par(5, w.handle()); w.par(330, hTblLayer);
    w.par(100, 'AcDbSymbolTableRecord'); w.par(100, 'AcDbLayerTableRecord');
    w.par(2, c.nombre); w.par(70, 0); w.par(62, c.color); w.par(6, c.lt); w.par(370, c.lw);
    w.par(390, '0');
  }
  w.par(0, 'ENDTAB');

  // STYLE
  const hStyleStd = w.handle();
  w.par(0, 'TABLE'); w.par(2, 'STYLE'); w.par(5, hTblStyle); w.par(330, '0');
  w.par(100, 'AcDbSymbolTable'); w.par(70, 1);
  w.par(0, 'STYLE'); w.par(5, hStyleStd); w.par(330, hTblStyle);
  w.par(100, 'AcDbSymbolTableRecord'); w.par(100, 'AcDbTextStyleTableRecord');
  w.par(2, 'STANDARD'); w.par(70, 0); w.par(40, 0); w.par(41, 1); w.par(50, 0);
  w.par(71, 0); w.par(42, 0.16); w.par(3, 'txt'); w.par(4, '');
  w.par(0, 'ENDTAB');

  // VIEW, UCS
  w.par(0, 'TABLE'); w.par(2, 'VIEW'); w.par(5, hTblView); w.par(330, '0');
  w.par(100, 'AcDbSymbolTable'); w.par(70, 0); w.par(0, 'ENDTAB');

  w.par(0, 'TABLE'); w.par(2, 'UCS'); w.par(5, hTblUcs); w.par(330, '0');
  w.par(100, 'AcDbSymbolTable'); w.par(70, 0); w.par(0, 'ENDTAB');

  // APPID
  w.par(0, 'TABLE'); w.par(2, 'APPID'); w.par(5, hTblAppid); w.par(330, '0');
  w.par(100, 'AcDbSymbolTable'); w.par(70, 1);
  w.par(0, 'APPID'); w.par(5, w.handle()); w.par(330, hTblAppid);
  w.par(100, 'AcDbSymbolTableRecord'); w.par(100, 'AcDbRegAppTableRecord');
  w.par(2, 'ACAD'); w.par(70, 0);
  w.par(0, 'ENDTAB');

  // DIMSTYLE
  w.par(0, 'TABLE'); w.par(2, 'DIMSTYLE'); w.par(5, hTblDimstyle); w.par(330, '0');
  w.par(100, 'AcDbSymbolTable'); w.par(70, 1);
  w.par(100, 'AcDbDimStyleTable'); w.par(71, 1);
  w.par(0, 'DIMSTYLE'); w.par(105, w.handle()); w.par(330, hTblDimstyle);
  w.par(100, 'AcDbSymbolTableRecord'); w.par(100, 'AcDbDimStyleTableRecord');
  w.par(2, 'ARQ'); w.par(70, 0);
  w.par(40, 1); // DIMSCALE
  w.par(41, 0.08); // DIMASZ
  w.par(42, 0.06); // DIMEXO
  w.par(44, 0.08); // DIMEXE
  w.par(140, 0.13); // DIMTXT
  w.par(147, 0.05); // DIMGAP
  w.par(271, 2); // DIMDEC
  w.par(278, 44); // DIMDSEP = coma ','
  w.par(340, hStyleStd); // DIMTXSTY
  w.par(0, 'ENDTAB');

  // BLOCK_RECORD (*Model_Space, *Paper_Space y los bloques *D1..*Dn de cotas)
  w.par(0, 'TABLE'); w.par(2, 'BLOCK_RECORD'); w.par(5, hTblBlockRec); w.par(330, '0');
  w.par(100, 'AcDbSymbolTable'); w.par(70, 2 + bloquesCota.length);

  for (const [hr, nom] of [[hRecMS, '*Model_Space'], [hRecPS, '*Paper_Space']]) {
    w.par(0, 'BLOCK_RECORD'); w.par(5, hr); w.par(330, hTblBlockRec);
    w.par(100, 'AcDbSymbolTableRecord'); w.par(100, 'AcDbBlockTableRecord');
    w.par(2, nom); w.par(70, 0);
  }
  for (const bc of bloquesCota) {
    w.par(0, 'BLOCK_RECORD'); w.par(5, bc.hRec); w.par(330, hTblBlockRec);
    w.par(100, 'AcDbSymbolTableRecord'); w.par(100, 'AcDbBlockTableRecord');
    w.par(2, bc.nombre); w.par(70, 0);
  }
  w.par(0, 'ENDTAB');

  w.par(0, 'ENDSEC');

  // ==================== BLOCKS ====================
  w.par(0, 'SECTION');
  w.par(2, 'BLOCKS');

  for (const [hb, hr, nom] of [[hBloqueMS, hRecMS, '*Model_Space'], [hBloquePS, hRecPS, '*Paper_Space']]) {
    w.par(0, 'BLOCK'); w.par(5, hb); w.par(330, hr);
    w.par(100, 'AcDbEntity'); w.par(8, '0');
    w.par(100, 'AcDbBlockBegin'); w.par(2, nom); w.par(70, 0);
    w.par(10, 0); w.par(20, 0); w.par(30, 0); w.par(3, nom); w.par(1, '');
    w.par(0, 'ENDBLK'); w.par(5, w.handle()); w.par(330, hr);
    w.par(100, 'AcDbEntity'); w.par(8, '0'); w.par(100, 'AcDbBlockEnd');
  }

  for (const bc of bloquesCota) {
    w.par(0, 'BLOCK'); w.par(5, bc.hBloque); w.par(330, bc.hRec);
    w.par(100, 'AcDbEntity'); w.par(8, '0');
    w.par(100, 'AcDbBlockBegin'); w.par(2, bc.nombre); w.par(70, 1); // 1 = bloque anónimo
    w.par(10, 0); w.par(20, 0); w.par(30, 0); w.par(3, bc.nombre); w.par(1, '');
    emitirContenidoBloqueCota(w, bc.cota, bc.hRec);
    w.par(0, 'ENDBLK'); w.par(5, bc.hEndblk); w.par(330, bc.hRec);
    w.par(100, 'AcDbEntity'); w.par(8, '0'); w.par(100, 'AcDbBlockEnd');
  }
  w.par(0, 'ENDSEC');

  // ==================== ENTITIES ====================
  w.par(0, 'SECTION');
  w.par(2, 'ENTITIES');

  // 1. Muros y pilares como polilíneas cerradas (LWPOLYLINE)
  for (const s of solidosEnCorte(piso)) {
    const [x0, y0, x1, y1] = s.caja;
    const cy0 = cadY(y1), cy1 = cadY(y0);
    const capa = s.tipo === 'pilar' ? 'PILARES' : 'MUROS';
    emitirRectangulo(w, capa, x0, cy0, x1, cy1, hRecMS);
    if (s.tipo === 'pilar') {
      emitirLinea(w, 'PILARES', x0, cy0, x1, cy1, hRecMS);
      emitirLinea(w, 'PILARES', x1, cy0, x0, cy1, hRecMS);
    }
  }

  // 2. Huecos, carpintería y puertas (hojas + arcos de 90° en CCW CAD)
  for (const h of piso.datos.huecos) {
    const geo = geometriaHueco(piso, h);
    const [x0, y0, x1, y1] = h.caja;
    const cy0 = cadY(y1), cy1 = cadY(y0);

    if (h.tipo === 'paso') {
      if (geo.horizontal) {
        emitirLinea(w, 'HUECOS', x0, cy0, x1, cy0, hRecMS, { tipoLinea: 'DASHED' });
        emitirLinea(w, 'HUECOS', x0, cy1, x1, cy1, hRecMS, { tipoLinea: 'DASHED' });
      } else {
        emitirLinea(w, 'HUECOS', x0, cy0, x0, cy1, hRecMS, { tipoLinea: 'DASHED' });
        emitirLinea(w, 'HUECOS', x1, cy0, x1, cy1, hRecMS, { tipoLinea: 'DASHED' });
      }
      continue;
    }

    if (h.tipo === 'ventana' || h.tipo === 'balconera') {
      emitirRectangulo(w, 'HUECOS', x0, cy0, x1, cy1, hRecMS);
      const sep = Math.min(0.024, geo.grosor * 0.14);
      const midY = (cy0 + cy1) / 2, midX = (x0 + x1) / 2;
      if (geo.horizontal) {
        emitirLinea(w, 'HUECOS', x0, midY - sep, x1, midY - sep, hRecMS);
        emitirLinea(w, 'HUECOS', x0, midY + sep, x1, midY + sep, hRecMS);
      } else {
        emitirLinea(w, 'HUECOS', midX - sep, cy0, midX - sep, cy1, hRecMS);
        emitirLinea(w, 'HUECOS', midX + sep, cy0, midX + sep, cy1, hRecMS);
      }
    }

    for (const hj of geo.hojas) {
      if (hj.tipo !== 'abatible' || !hj.dibujarArco) continue;
      const bx = hj.bisagra[0], by = cadY(hj.bisagra[1]);
      const cx = hj.cerrado[0], cy = cadY(hj.cerrado[1]);
      const ax = hj.abierto[0], ay = cadY(hj.abierto[1]);
      emitirLinea(w, 'PUERTAS', bx, by, ax, ay, hRecMS);

      const a1 = ((Math.atan2(cy - by, cx - bx) * 180) / Math.PI + 360) % 360;
      const a2 = ((Math.atan2(ay - by, ax - bx) * 180) / Math.PI + 360) % 360;
      const dif = (a2 - a1 + 360) % 360;
      const [ini, fin] = dif <= 180 ? [a1, a2] : [a2, a1];
      emitirArco(w, 'PUERTAS', bx, by, hj.len, ini, fin, hRecMS);
    }
  }

  // 3. Falsos techos en capa FALSO_TECHO (discontinua)
  for (const ft of piso.falsosTechos) {
    if (piso.espacio.get(ft.espacio)?.parteDe) continue;
    const pts = ft.poligono.map(([x, y]) => [x, cadY(y)]);
    emitirPolilinea(w, 'FALSO_TECHO', pts, hRecMS, { cerrada: true, tipoLinea: 'DASHED' });
  }

  // 4. Cocina, baños y equipamiento fijo
  for (const q of piso.datos.equipamiento) {
    emitirEquipamientoCad(w, q, hRecMS);
  }

  // 5. Mobiliario (opcional)
  if (muebles) {
    for (const m of piso.datos.muebles) emitirMuebleCad(w, m, hRecMS);
  }

  // 6. Textos de estancias (nombre, superficie y altura)
  for (const e of piso.datos.espacios) {
    const area = piso.superficie(e.id);
    if (e.parteDe || area < 1.0) continue;
    const pt = puntoEtiquetaEspacio(piso, e);
    const tx = pt.x, ty = cadY(pt.y);
    const nombreLimpio = e.nombre.replace(/\s*\([^)]*\)\s*/g, '').trim();
    emitirTexto(w, 'TEXTOS', tx, ty + 0.08, 0.16, nombreLimpio, hRecMS, { hAlign: 1 });
    emitirTexto(w, 'TEXTOS', tx, ty - 0.12, 0.13, `${num(area, 2)} m²`, hRecMS, { hAlign: 1 });
    if (e.techo.z !== null) {
      emitirTexto(w, 'TEXTOS', tx, ty - 0.28, 0.10, `h=${num(e.techo.z, 2)} m`, hRecMS, { hAlign: 1, color: 8 });
    }
  }

  // 7. Entidades DIMENSION reales vinculadas a los bloques *D1..*Dn
  for (const bc of bloquesCota) {
    const c = bc.cota;
    const rot = c.eje === 'x' ? 0 : 90;
    const mx = c.eje === 'x' ? (c.p1[0] + c.p2[0]) / 2 : c.pos[0] - 0.06;
    const my = c.eje === 'x' ? c.pos[1] + 0.06 : (c.p1[1] + c.p2[1]) / 2;

    w.par(0, 'DIMENSION');
    w.par(5, w.handle());
    w.par(330, hRecMS);
    w.par(100, 'AcDbEntity');
    w.par(8, 'COTAS');
    w.par(100, 'AcDbDimension');
    w.par(2, bc.nombre);
    // 10/20: punto en la línea de cota
    w.par(10, n(c.eje === 'x' ? c.p2[0] : c.pos[0]));
    w.par(20, n(c.eje === 'x' ? c.pos[1] : c.p2[1]));
    w.par(30, 0);
    // 11/21: punto medio del texto
    w.par(11, n(mx)); w.par(21, n(my)); w.par(31, 0);
    w.par(70, 32); // 0 = linear rotated + 32 = bloque propio
    w.par(71, 5); // punto de inserción centrado
    w.par(1, num(c.metros, 2));
    w.par(3, 'ARQ');
    w.par(100, 'AcDbAlignedDimension');
    w.par(13, n(c.p1[0])); w.par(23, n(c.p1[1])); w.par(33, 0);
    w.par(14, n(c.p2[0])); w.par(24, n(c.p2[1])); w.par(34, 0);
    w.par(50, rot);
    w.par(100, 'AcDbRotatedDimension');
  }

  // 8. Medidas de la propuesta en capa MEDIDAS
  const colorPorFuente = { foto: 3, plano: 5, tabla: 5, supuesto: 40 };
  for (const med of medidas ?? []) {
    if (!med?.a || !med?.b) continue;
    const res = piso.medir(med.a, med.b);
    const col = colorPorFuente[res.fuente] ?? 1;
    const x1 = med.a[0], y1 = cadY(med.a[1]);
    const x2 = med.b[0], y2 = cadY(med.b[1]);
    emitirLinea(w, 'MEDIDAS', x1, y1, x2, y2, hRecMS, { color: col });
    emitirCirculo(w, 'MEDIDAS', x1, y1, 0.04, hRecMS, { color: col });
    emitirCirculo(w, 'MEDIDAS', x2, y2, 0.04, hRecMS, { color: col });
    const etiq = `${num(res.metros, 2)} m (±${Math.round(res.margen * 100)} cm, ${t(`pdf.fuente.corta.${res.fuente}`)})` + (med.nota ? ` — ${med.nota}` : '');
    emitirTexto(w, 'MEDIDAS', (x1 + x2) / 2, (y1 + y2) / 2 + 0.08, 0.13, etiq, hRecMS, { hAlign: 1, color: col });
  }

  // 9. Aviso de fiabilidad y notas técnicas en TEXTOS debajo del plano
  const yAviso = cadY(maxY) - 0.75;
  emitirTexto(w, 'TEXTOS', minX, yAviso, 0.22, `${piso.datos.proyecto.nombre} — ${piso.datos.proyecto.subtitulo ?? ''}`, hRecMS);
  emitirTexto(w, 'TEXTOS', minX, yAviso - 0.34, 0.16, t('aviso.titulo'), hRecMS, { color: 1 });
  emitirTexto(w, 'TEXTOS', minX, yAviso - 0.62, 0.13, t('aviso.cuerpo'), hRecMS);
  emitirTexto(w, 'TEXTOS', minX, yAviso - 0.88, 0.12, `${t('dxf.notaEscala')} ${t('dxf.notaNorte')}`, hRecMS, { color: 8 });
  emitirTexto(w, 'TEXTOS', minX, yAviso - 1.12, 0.12, t('dxf.notaFuentes'), hRecMS, { color: 8 });

  w.par(0, 'ENDSEC');

  // ==================== OBJECTS ====================
  w.par(0, 'SECTION');
  w.par(2, 'OBJECTS');
  w.par(0, 'DICTIONARY'); w.par(5, hDictRaiz); w.par(330, '0');
  w.par(100, 'AcDbDictionary'); w.par(281, 1);
  w.par(3, 'ACAD_GROUP'); w.par(350, hDictGrupo);

  w.par(0, 'DICTIONARY'); w.par(5, hDictGrupo); w.par(330, hDictRaiz);
  w.par(100, 'AcDbDictionary'); w.par(281, 1);
  w.par(0, 'ENDSEC');

  w.par(0, 'EOF');

  // Actualizar $HANDSEED con el siguiente handle libre real
  w.lineas[idxHandseed] = (w.siguienteHandle + 16).toString(16).toUpperCase();

  return w.texto();
}
