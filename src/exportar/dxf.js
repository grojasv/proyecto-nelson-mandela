// Exportador DXF (AC1021 / R2007 UTF-8) en metros a escala real 1:1 ($INSUNITS = 6).
// Ejes DXF según docs/CONTRATOS.md: (x, -y). Sin metadatos personales ni rutas locales.
// Produce muros cerrados (LWPOLYLINE), huecos, arcos de puerta, falsos techos, símbolos y cotas DIMENSION reales.
import { aEscuadra, cadenas, remates } from '../plano/cadenas.js';
import { num, cmMargen, planta, aPlano } from '../nucleo/piso.js';
import textosExp from '../i18n/es/exportar.js';
import {
  cajaPiso,
  solidosEnCorte,
  geometriaHueco,
  disponerAnotaciones,
  lineasNombreEspacio,
  cotasExteriores,
} from '../plano/geometria.js';
import {
  carpinteria, ordenarEquipamiento,
  ordenarMuebles,
  trazosEquipamiento,
  trazosMueble,
} from '../plano/simbolos.js';
import { EN_EJES, trazosReforma, nombreReforma } from '../plano/reforma.js';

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

const ESTILOS_DISCONTINUOS_CAD = new Set(['muebleAlto', 'huecoAparato', 'armarioBarra', 'alfombraBorde', 'reformaQuita']);

function emitirElipsePoli(w, capa, cx, cy, rx, ry, handlePropietario, opts = {}) {
  const pasos = 24;
  const pts = [];
  for (let i = 0; i < pasos; i++) {
    const a = (i * 2 * Math.PI) / pasos;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  emitirPolilinea(w, capa, pts, handlePropietario, { cerrada: true, ...opts });
}

/** Emite las primitivas compartidas de src/plano/simbolos.js en coordenadas CAD (x, -y). */
function emitirTrazosCad(w, capa, trazos, hMS, objeto) {
  const cad = p => { const [x, y] = aPlano(objeto, p); return [x, cadY(y)]; };
  for (const p of trazos) {
    const tipoLinea = ESTILOS_DISCONTINUOS_CAD.has(p.estilo) ? 'DASHED' : null;
    if (objeto.giro && p.tipo === 'rect') {
      const puntos = planta({ caja: [p.x, p.y, p.x + p.w, p.y + p.h] });
      emitirPolilinea(w, capa, puntos.map(cad), hMS, { tipoLinea });
    } else if (objeto.giro && p.tipo === 'elipse') {
      const puntos = Array.from({ length: 32 }, (_, i) => {
        const a = i * Math.PI / 16;
        return cad([p.cx + Math.cos(a) * p.rx, p.cy + Math.sin(a) * p.ry]);
      });
      emitirPolilinea(w, capa, puntos, hMS, { tipoLinea });
    } else if (p.tipo === 'rect') {
      emitirRectangulo(w, capa, p.x, cadY(p.y + p.h), p.x + p.w, cadY(p.y), hMS, { tipoLinea });
    } else if (p.tipo === 'linea') {
      emitirLinea(w, capa, ...cad([p.x1, p.y1]), ...cad([p.x2, p.y2]), hMS, { tipoLinea });
    } else if (p.tipo === 'circulo') {
      emitirCirculo(w, capa, ...cad([p.cx, p.cy]), p.r, hMS);
    } else if (p.tipo === 'elipse') {
      emitirElipsePoli(w, capa, p.cx, cadY(p.cy), p.rx, p.ry, hMS, { tipoLinea });
    }
  }
}

/**
 * Recolecta las cotas DIMENSION (interiores + exteriores) en coordenadas CAD (x, -y)
 * para construir sus bloques *D1..*Dn y las entidades DIMENSION reales en COTAS.
 */
function construirCotasDxf(piso, anotaciones) {
  const cotas = [];
  const cad = ([x, y]) => [x, -y];
  const girada = c => ({ p1: cad(c.p0), p2: cad(c.p1), pos: cad(c.textoPos),
    metros: c.metros, rot: -c.angulo, marcas: remates(c).map(par => par.map(cad)), interior: true });

  // Cotas interiores por estancia (evitando obstáculos, arcos y rótulos)
  for (const e of piso.datos.espacios) {
    if (e.parteDe) continue;
    const info = anotaciones.get(e.id);
    if (!info) continue;
    for (const c of info.cotas.dibujadas) {
      if (c.angulo != null) { cotas.push(girada(c)); continue; }
      cotas.push({
        p1: [c.p0[0], cadY(c.p0[1])],
        p2: [c.p1[0], cadY(c.p1[1])],
        pos: [c.textoPos[0], cadY(c.textoPos[1])],
        lineaPos: c.eje === 'x' ? cadY(c.p0[1]) : c.p0[0],
        metros: c.metros,
        eje: c.eje,
        interior: true,
      });
    }
  }

  // Cotas exteriores: ancho total, fondo total y cadena de huecos norte
  const filas = cadenas(piso, true);
  if (filas.length) {
    cotas.push(...filas.map(girada));
    return cotas;
  }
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

  if (c.marcas) {
    emitirLinea(w, 'COTAS', x1, y1, x2, y2, handleBloque);
    for (const [a, b] of c.marcas) emitirLinea(w, 'COTAS', ...a, ...b, handleBloque);
    emitirTexto(w, 'COTAS', px, py, 0.13, textoCota, handleBloque, { rotacion: c.rot, hAlign: 1, vAlign: 2 });
  } else if (c.eje === 'x') {
    const yl = c.lineaPos ?? py;
    if (!c.interior) {
      const signo = yl >= y1 ? 1 : -1;
      emitirLinea(w, 'COTAS', x1, y1 + signo * 0.06, x1, yl + signo * 0.08, handleBloque);
      emitirLinea(w, 'COTAS', x2, y2 + signo * 0.06, x2, yl + signo * 0.08, handleBloque);
    }
    emitirLinea(w, 'COTAS', x1, yl, x2, yl, handleBloque);
    emitirLinea(w, 'COTAS', x1 - tk, yl - tk, x1 + tk, yl + tk, handleBloque);
    emitirLinea(w, 'COTAS', x2 - tk, yl - tk, x2 + tk, yl + tk, handleBloque);
    emitirTexto(w, 'COTAS', c.interior ? px : (x1 + x2) / 2, c.interior ? py : yl + 0.06, 0.13, textoCota, handleBloque, { hAlign: 1, vAlign: c.interior ? 2 : 0 });
  } else {
    const xl = c.lineaPos ?? px;
    if (!c.interior) {
      const signo = xl <= x1 ? -1 : 1;
      emitirLinea(w, 'COTAS', x1 + signo * 0.06, y1, xl + signo * 0.08, y1, handleBloque);
      emitirLinea(w, 'COTAS', x2 + signo * 0.06, y2, xl + signo * 0.08, y2, handleBloque);
    }
    emitirLinea(w, 'COTAS', xl, y1, xl, y2, handleBloque);
    emitirLinea(w, 'COTAS', xl - tk, y1 - tk, xl + tk, y1 + tk, handleBloque);
    emitirLinea(w, 'COTAS', xl - tk, y2 - tk, xl + tk, y2 + tk, handleBloque);
    emitirTexto(w, 'COTAS', c.interior ? px : xl - 0.06, c.interior ? py : (y1 + y2) / 2, 0.13, textoCota, handleBloque, { rotacion: 90, hAlign: 1, vAlign: c.interior ? 2 : 0 });
  }
}

function resolverPropuestaDxf(piso, { propuesta = null, nombre = '' } = {}) {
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

function envolverLineasDxf(texto, maxChars = 92) {
  const salida = [];
  const raw = String(texto ?? '').replace(/\r\n?/g, '\n').split('\n');
  for (const linea of raw) {
    const limpia = linea.trim();
    if (!limpia) {
      if (salida.length && salida.at(-1) !== '') salida.push('');
      continue;
    }
    const palabras = limpia.split(/\s+/);
    let actual = '';
    for (const pal of palabras) {
      if (!actual) {
        actual = pal;
      } else if (actual.length + 1 + pal.length <= maxChars) {
        actual += ` ${pal}`;
      } else {
        salida.push(actual);
        actual = pal;
      }
    }
    if (actual) salida.push(actual);
  }
  while (salida.length && salida.at(-1) === '') salida.pop();
  return salida;
}

/**
 * Exporta el piso en formato DXF (metros, escala real 1:1, $INSUNITS = 6).
 * Contrato: exportarDXF(piso, { muebles, medidas, nombre, propuesta }) → string
 */
export function exportarDXF(piso, { muebles = false, medidas = [], nombre = '', propuesta = null } = {}) {
  const w = new EscritorDxf();
  const [minX, minY, maxX, maxY] = cajaPiso(piso, { incluirMuebles: muebles, acotar: 'total' });
  const anotaciones = disponerAnotaciones(piso, { incluirMuebles: muebles });
  const cotas = construirCotasDxf(piso, anotaciones);
  const prop = resolverPropuestaDxf(piso, { propuesta, nombre });
  const lineasNotasProp = prop.notas ? envolverLineasDxf(prop.notas, 92) : [];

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

  // Calcular límites CAD incluyendo cotas, bloque de aviso y notas de la propuesta
  const altoNotasCad = lineasNotasProp.length ? 0.45 + lineasNotasProp.length * 0.22 : 0;
  const extMinX = minX - 1.5;
  const extMinY = cadY(maxY) - 2.6 - altoNotasCad;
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
    ...(piso.datos.reforma ? [{ nombre: 'REFORMA', color: 30, lt: 'Continuous', lw: 25 }] : []),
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
    if (!s.caja) {
      const puntos = s.poligono.map(([x, y]) => [x, cadY(y)]);
      const pilar = s.tipo === 'pilar';
      emitirPolilinea(w, pilar ? 'PILARES' : 'MUROS', puntos, hRecMS);
      if (pilar && puntos.length === 4) for (const i of [0, 1])
        emitirLinea(w, 'PILARES', ...puntos[i], ...puntos[i + 2], hRecMS);
      continue;
    }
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

    const detalle = carpinteria(piso, geo);
    if (detalle) emitirTrazosCad(w, 'HUECOS', detalle, hRecMS, h);
    else if (h.tipo === 'paso') {
      if (geo.horizontal) {
        emitirLinea(w, 'HUECOS', x0, cy0, x1, cy0, hRecMS, { tipoLinea: 'DASHED' });
        emitirLinea(w, 'HUECOS', x0, cy1, x1, cy1, hRecMS, { tipoLinea: 'DASHED' });
      } else {
        emitirLinea(w, 'HUECOS', x0, cy0, x0, cy1, hRecMS, { tipoLinea: 'DASHED' });
        emitirLinea(w, 'HUECOS', x1, cy0, x1, cy1, hRecMS, { tipoLinea: 'DASHED' });
      }
      continue;
    }

    else if (h.tipo === 'ventana' || h.tipo === 'balconera') {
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

  // 4. Cocina, baños y equipamiento fijo (símbolos compartidos)
  for (const q of ordenarEquipamiento(piso.datos.equipamiento)) {
    const capa = (q.tipo === 'murete' || q.tipo === 'barandilla' || q.tipo === 'losa') ? 'HUECOS' : 'COCINA_Y_BANOS';
    emitirTrazosCad(w, capa, trazosEquipamiento(q, { omitirSecundarios: true }), hRecMS, q);
  }

  // 5. Mobiliario opcional (símbolos compartidos)
  if (muebles) {
    for (const m of ordenarMuebles(piso.datos.muebles)) {
      emitirTrazosCad(w, 'MUEBLES', trazosMueble(m), hRecMS, m);
    }
  }

  // Lo que cambia la reforma, en su propia capa
  const reforma = trazosReforma(piso, { muebles });
  if (reforma.length) emitirTrazosCad(w, 'REFORMA', reforma, hRecMS, EN_EJES);

  // 6. Textos de estancias (nombre, superficie y altura en posición automática libre)
  for (const e of piso.datos.espacios) {
    const area = piso.superficie(e.id);
    if (e.parteDe || area < 1.0) continue;
    const info = anotaciones.get(e.id);
    if (!info) continue;
    const nombreLimpio = e.nombre.replace(/\s*\([^)]*\)\s*/g, '').trim();
    // En una planta girada el nombre largo va en dos líneas, como en el plano, para no pisar las cotas.
    const lineas = aEscuadra(piso) ? [nombreLimpio] : lineasNombreEspacio(e.nombre, info.cotas.ancho);
    const tx = info.etiqueta.x, ty = cadY(info.etiqueta.y) - 0.1 * (lineas.length - 1);
    lineas.forEach((l, i) => emitirTexto(w, 'TEXTOS', tx, ty + 0.08 + 0.2 * (lineas.length - 1 - i), 0.16, l, hRecMS, { hAlign: 1 }));
    emitirTexto(w, 'TEXTOS', tx, ty - 0.12, 0.13, `${num(area, 2)} m²`, hRecMS, { hAlign: 1 });
    if (e.techo.z !== null) {
      emitirTexto(w, 'TEXTOS', tx, ty - 0.28, 0.10, `h=${num(e.techo.z, 2)} m`, hRecMS, { hAlign: 1, color: 8 });
    }
  }

  // 7. Entidades DIMENSION reales vinculadas a los bloques *D1..*Dn
  for (const bc of bloquesCota) {
    const c = bc.cota;
    const rot = c.rot == null ? (c.eje === 'x' ? 0 : 90) : n(c.rot);
    const lineaX = c.marcas || c.eje === 'x' ? c.p2[0] : (c.lineaPos ?? c.pos[0]);
    const lineaY = !c.marcas && c.eje === 'x' ? (c.lineaPos ?? c.pos[1]) : c.p2[1];
    const mx = c.interior ? c.pos[0] : (c.eje === 'x' ? (c.p1[0] + c.p2[0]) / 2 : c.pos[0] - 0.06);
    const my = c.interior ? c.pos[1] : (c.eje === 'x' ? c.pos[1] + 0.06 : (c.p1[1] + c.p2[1]) / 2);

    w.par(0, 'DIMENSION');
    w.par(5, w.handle());
    w.par(330, hRecMS);
    w.par(100, 'AcDbEntity');
    w.par(8, 'COTAS');
    w.par(100, 'AcDbDimension');
    w.par(2, bc.nombre);
    // 10/20: punto en la línea de cota
    w.par(10, n(lineaX));
    w.par(20, n(lineaY));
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
    const difAltura = res.vertical >= 0.005 ? `, ${t('dxf.diferenciaAltura', { z: num(res.vertical, 2) })}` : '';
    const etiq = `${num(res.metros, 2)} m (±${cmMargen(res.margen)} cm, ${t(`pdf.fuente.corta.${res.fuente}`)}${difAltura})` + (med.nota ? ` — ${med.nota}` : '');
    emitirTexto(w, 'MEDIDAS', (x1 + x2) / 2, (y1 + y2) / 2 + 0.08, 0.13, etiq, hRecMS, { hAlign: 1, color: col });
  }

  // 9. Aviso de fiabilidad y notas técnicas en TEXTOS debajo del plano
  const yAviso = cadY(maxY) - 0.75;
  const etiquetaEstado = [
    nombreReforma(piso),
    prop.hayPropuesta && (prop.nombre ? `${t('pdf.propuesta')}: ${prop.nombre}` : t('pdf.propuesta')),
  ].filter(Boolean).join(' — ') || t('pdf.estadoActual');
  emitirTexto(w, 'TEXTOS', minX, yAviso, 0.22, `${piso.datos.proyecto.nombre} — ${etiquetaEstado}`, hRecMS);
  emitirTexto(w, 'TEXTOS', minX, yAviso - 0.34, 0.16, t('aviso.titulo'), hRecMS, { color: 1 });
  emitirTexto(w, 'TEXTOS', minX, yAviso - 0.62, 0.13, t('aviso.cuerpo'), hRecMS);
  emitirTexto(w, 'TEXTOS', minX, yAviso - 0.88, 0.12, `${t(cotasExteriores(piso).cadenaNorte.length ? 'dxf.notaEscala' : 'dxf.notaEscalaSinFachada')} ${t('dxf.notaNorte')}`, hRecMS, { color: 8 });
  emitirTexto(w, 'TEXTOS', minX, yAviso - 1.12, 0.12, t('dxf.notaFuentes', {
    foto: cmMargen(piso.datos.fuentes.foto.margen), plano: cmMargen(piso.datos.fuentes.plano.margen),
    supuesto: cmMargen(piso.datos.fuentes.supuesto.margen),
  }), hRecMS, { color: 8 });
  if (lineasNotasProp.length) {
    let yNota = yAviso - 1.48;
    emitirTexto(w, 'TEXTOS', minX, yNota, 0.14, t('pdf.notasPropuesta'), hRecMS, { color: 1 });
    yNota -= 0.26;
    for (const lin of lineasNotasProp) {
      if (lin) emitirTexto(w, 'TEXTOS', minX, yNota, 0.12, lin, hRecMS);
      yNota -= lin ? 0.21 : 0.14;
    }
  }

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
