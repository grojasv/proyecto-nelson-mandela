// Almacén, validación estricta, migración por versión y enlace comprimido de propuestas.
// Sin DOM: se prueba directamente en Node y funciona igual en navegador.
import textosProp from '../i18n/es/propuestas.js';
import { comprimirTexto, descomprimirTexto } from './compresion.js';

export const FORMATO_ACTUAL = 'propuesta/1';
export const MAX_BYTES_ARCHIVO = 512 * 1024;
export const MAX_CHARS_ENLACE = 32 * 1024;
const MAX_MEDIDAS = 300;
const MAX_VISTAS = 100;
const MAX_TEXTO_CORTO = 160;
const MAX_NOTAS = 8000;
const CLAVES_PROHIBIDAS = new Set(['__proto__', 'constructor', 'prototype']);

const t = (clave, datos = {}) =>
  (textosProp[clave] ?? clave).replace(/\{(\w+)\}/g, (_, k) => datos[k] ?? `{${k}}`);

const esObjetoPlano = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const esNumFinito = (v, lim = 1000) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= lim;

/** Clona de forma segura valores JSON descartando claves peligrosas y funciones/símbolos. */
function clonarSeguro(val, profundidad = 0) {
  if (profundidad > 32) return null;
  if (val === null || typeof val === 'boolean' || typeof val === 'string') return val;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (Array.isArray(val)) return val.map((x) => clonarSeguro(x, profundidad + 1));
  if (esObjetoPlano(val)) {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (CLAVES_PROHIBIDAS.has(k)) continue;
      if (v === undefined || typeof v === 'function' || typeof v === 'symbol') continue;
      out[k] = clonarSeguro(v, profundidad + 1);
    }
    return out;
  }
  return null;
}

/** Genera un identificador corto único sin datos personales. */
export function generarId(prefijo = 'p') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefijo}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefijo}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Migración por versión de formato.
 * Prepara la evolución futura (`propuesta/0` → `propuesta/1`, o aceptar versiones menores compatibles).
 */
export function migrarPropuesta(raw) {
  if (!esObjetoPlano(raw)) throw new Error(t('error.datos'));
  const copia = clonarSeguro(raw);

  // Compatibilidad con posibles borradores sin prefijo o versión 0
  if (copia.formato === 'propuesta/0' || copia.version === 0) {
    copia.formato = FORMATO_ACTUAL;
    if (!Array.isArray(copia.cambios)) copia.cambios = [];
  }

  if (typeof copia.formato !== 'string') throw new Error(t('error.formato'));
  const m = /^propuesta\/(\d+)$/.exec(copia.formato);
  if (!m) throw new Error(t('error.formato'));
  const ver = Number(m[1]);
  if (ver < 1) throw new Error(t('error.formato'));
  if (ver > 1) {
    // Una versión futura desconocida no se corrompe en silencio: avisamos claramente
    throw new Error(t('error.formato'));
  }

  return copia;
}

function validarPunto3D(p) {
  if (!Array.isArray(p) || p.length !== 3) throw new Error(t('error.datos'));
  const [x, y, z] = p;
  if (!esNumFinito(x, 500) || !esNumFinito(y, 500) || !esNumFinito(z, 200)) {
    throw new Error(t('error.datos'));
  }
  return [x, y, z];
}

function validarMedida(raw) {
  if (!esObjetoPlano(raw)) throw new Error(t('error.datos'));
  const extra = clonarSeguro(raw);
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.slice(0, 64) : generarId('m');
  const a = validarPunto3D(raw.a);
  const b = validarPunto3D(raw.b);
  const nota = raw.nota == null ? '' : (typeof raw.nota === 'string' ? raw.nota.slice(0, MAX_TEXTO_CORTO) : (() => { throw new Error(t('error.datos')); })());
  return { ...extra, id, a, b, nota };
}

function validarVista(raw) {
  if (!esObjetoPlano(raw) || !esObjetoPlano(raw.camara)) throw new Error(t('error.datos'));
  const extra = clonarSeguro(raw);
  const extraCam = clonarSeguro(raw.camara);
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.slice(0, 64) : generarId('v');
  const nombre = typeof raw.nombre === 'string' ? raw.nombre.slice(0, MAX_TEXTO_CORTO) : '';
  const modo = typeof raw.modo === 'string' && raw.modo.trim() ? raw.modo.slice(0, 32) : 'dentro';
  const p = validarPunto3D(raw.camara.p);
  if (!esNumFinito(raw.camara.rumbo, 100) || !esNumFinito(raw.camara.cabeceo, 100)) {
    throw new Error(t('error.datos'));
  }
  const camara = { ...extraCam, p, rumbo: raw.camara.rumbo, cabeceo: raw.camara.cabeceo };
  if (raw.camara.distancia !== undefined) {
    if (!esNumFinito(raw.camara.distancia, 500) || raw.camara.distancia < 0) {
      throw new Error(t('error.datos'));
    }
    camara.distancia = raw.camara.distancia;
  }
  const muebles = raw.muebles === undefined ? false : (typeof raw.muebles === 'boolean' ? raw.muebles : (() => { throw new Error(t('error.datos')); })());
  return { ...extra, id, nombre, modo, camara, muebles };
}

/**
 * Valida estrictamente una propuesta y conserva `cambios` y cualquier campo desconocido
 * para compatibilidad con versiones futuras. Nunca interpreta HTML.
 */
export function validarPropuesta(raw, idProyectoEsperado = null) {
  const migrada = migrarPropuesta(raw);

  if (typeof migrada.proyecto !== 'string' || !migrada.proyecto.trim() || migrada.proyecto.length > 80) {
    throw new Error(t('error.datos'));
  }
  if (idProyectoEsperado && migrada.proyecto !== idProyectoEsperado) {
    throw new Error(t('error.proyecto', { otro: migrada.proyecto }));
  }

  const ahora = new Date().toISOString();
  const id = typeof migrada.id === 'string' && migrada.id.trim() ? migrada.id.slice(0, 64) : generarId('p');
  const nombre = typeof migrada.nombre === 'string'
    ? migrada.nombre.trim().slice(0, MAX_TEXTO_CORTO) || t('nombre.sinNombre')
    : (() => { throw new Error(t('error.datos')); })();

  const creada = typeof migrada.creada === 'string' && !Number.isNaN(Date.parse(migrada.creada))
    ? migrada.creada
    : ahora;
  const cambiada = typeof migrada.cambiada === 'string' && !Number.isNaN(Date.parse(migrada.cambiada))
    ? migrada.cambiada
    : creada;

  const notas = migrada.notas == null
    ? ''
    : (typeof migrada.notas === 'string' ? migrada.notas.slice(0, MAX_NOTAS) : (() => { throw new Error(t('error.datos')); })());

  if (migrada.medidas !== undefined && !Array.isArray(migrada.medidas)) throw new Error(t('error.datos'));
  if ((migrada.medidas?.length ?? 0) > MAX_MEDIDAS) throw new Error(t('error.tamano'));
  const medidas = (migrada.medidas ?? []).map(validarMedida);

  if (migrada.vistas !== undefined && !Array.isArray(migrada.vistas)) throw new Error(t('error.datos'));
  if ((migrada.vistas?.length ?? 0) > MAX_VISTAS) throw new Error(t('error.tamano'));
  const vistas = (migrada.vistas ?? []).map(validarVista);

  if (migrada.cambios !== undefined && !Array.isArray(migrada.cambios)) throw new Error(t('error.datos'));
  const cambios = Array.isArray(migrada.cambios) ? clonarSeguro(migrada.cambios) : [];

  // Conservar todos los campos desconocidos clonados de forma segura
  return {
    ...migrada,
    formato: FORMATO_ACTUAL,
    proyecto: migrada.proyecto,
    id,
    nombre,
    creada,
    cambiada,
    notas,
    medidas,
    vistas,
    cambios,
  };
}

// Compactación reversible de claves conocidas para acortar el enlace #p=... sin perder campos desconocidos
const MAPA_CLAVES = [
  ['formato', 'f'],
  ['proyecto', 'pr'],
  ['id', 'i'],
  ['nombre', 'n'],
  ['creada', 'cr'],
  ['cambiada', 'ca'],
  ['notas', 'nt'],
  ['medidas', 'm'],
  ['vistas', 'v'],
  ['cambios', 'c'],
];

function compactarParaEnlace(p) {
  const conocidas = new Set(MAPA_CLAVES.map(([k]) => k));
  const out = {};
  for (const [larga, corta] of MAPA_CLAVES) {
    if (larga === 'notas' && !p.notas) continue;
    if (larga === 'cambios' && Array.isArray(p.cambios) && p.cambios.length === 0) continue;
    if (larga === 'cambiada' && p.cambiada === p.creada) continue;
    out[corta] = p[larga];
  }
  const extra = {};
  let tieneExtra = false;
  for (const [k, v] of Object.entries(p)) {
    if (!conocidas.has(k)) { extra[k] = v; tieneExtra = true; }
  }
  if (tieneExtra) out._ = extra;
  return out;
}

function expandirDesdeEnlace(obj) {
  if (!esObjetoPlano(obj)) throw new Error(t('error.datos'));
  if (typeof obj.formato === 'string') return obj;
  const out = esObjetoPlano(obj._) ? { ...obj._ } : {};
  for (const [larga, corta] of MAPA_CLAVES) {
    if (corta in obj) out[larga] = obj[corta];
  }
  if (out.notas === undefined) out.notas = '';
  if (out.cambios === undefined) out.cambios = [];
  if (out.cambiada === undefined) out.cambiada = out.creada;
  return out;
}

/**
 * Crea un almacén de propuestas vinculado a un proyecto y un backend Storage.
 * Contrato: { lista(), leer(id), guardar(p), borrar(id), exportarArchivo(p), importarArchivo(texto), enlace(p, urlBase), desdeEnlace(url) }
 */
export function crearAlmacen(idProyecto, storage) {
  if (storage === undefined) {
    try { storage = globalThis.localStorage; } catch { storage = null; }
  }
  // Cada versión del piso y cada posición de la mesa, sus medidas. Hoy no lleva apellido.
  const claveBorrador = ({ variante, posicion } = {}) => ['arq:medidas:v1', idProyecto, variante, variante && posicion].filter(Boolean).join(':');
  function escribir(clave, texto) {
    try {
      if (texto === null) storage.removeItem(clave);
      else storage.setItem(clave, texto);
      if (storage.getItem(clave) !== texto) throw new Error();
    } catch {
      throw new Error(t('error.almacenamiento'));
    }
  }

  function leerBorrador(version) {
    try {
      const clave = claveBorrador(version), antigua = claveBorrador({ variante: version?.variante });
      let texto = storage?.getItem(clave);
      if (!texto && clave !== antigua && (texto = storage?.getItem(antigua))) {
        // Antes se guardaba uno por variante, sin decir la posición: se lo queda la primera que se abre.
        importarArchivo(texto);
        escribir(clave, texto); escribir(antigua, null);
      }
      return texto ? importarArchivo(texto).medidas : [];
    } catch { return []; }
  }

  function guardarBorrador(medidas, version) {
    const borrador = validarPropuesta({ formato: FORMATO_ACTUAL, proyecto: idProyecto, nombre: '', medidas }, idProyecto);
    escribir(claveBorrador(version), medidas.length ? JSON.stringify(borrador) : null);
  }

  const claveStorage = `arq:propuestas:v1:${idProyecto}`;
  const prefijoRespaldo = `arq:propuestas:respaldo:${idProyecto}`;
  let ultimoRespaldo = null;

  function leerMapaSeguro() {
    if (!storage) {
      return { mapa: {}, preservadas: {}, noCompatibles: 0, ilegible: false, textoCrudo: null, error: t('error.almacenamiento') };
    }
    let texto;
    try {
      texto = storage.getItem(claveStorage);
    } catch {
      return { mapa: {}, preservadas: {}, noCompatibles: 0, ilegible: false, textoCrudo: null, error: t('error.almacenamiento') };
    }
    if (!texto) {
      return { mapa: {}, preservadas: {}, noCompatibles: 0, ilegible: false, textoCrudo: null, error: null };
    }
    let crudo;
    try {
      crudo = JSON.parse(texto);
    } catch {
      return { mapa: {}, preservadas: {}, noCompatibles: 0, ilegible: true, textoCrudo: texto, error: null };
    }
    if (!esObjetoPlano(crudo)) {
      return { mapa: {}, preservadas: {}, noCompatibles: 0, ilegible: true, textoCrudo: texto, error: null };
    }
    const mapa = {};
    const preservadas = {};
    for (const [clave, item] of Object.entries(crudo)) {
      if (CLAVES_PROHIBIDAS.has(clave)) continue;
      try {
        const validada = validarPropuesta(item, idProyecto);
        mapa[validada.id] = validada;
      } catch {
        // Conservar intacta toda entrada que esta versión no entienda (p. ej. propuesta/2)
        preservadas[clave] = clonarSeguro(item);
      }
    }
    return {
      mapa,
      preservadas,
      noCompatibles: Object.keys(preservadas).length,
      ilegible: false,
      textoCrudo: texto,
      error: null,
    };
  }

  function apartarRespaldo(textoCrudo) {
    if (!storage) throw new Error(t('error.almacenamiento'));
    try {
      let clave = prefijoRespaldo;
      const previo = storage.getItem(clave);
      if (previo !== null && previo !== textoCrudo) {
        let seq = 0;
        const marca = Date.now();
        do {
          clave = seq === 0 ? `${prefijoRespaldo}:${marca}` : `${prefijoRespaldo}:${marca}-${seq}`;
          seq += 1;
        } while (storage.getItem(clave) !== null && storage.getItem(clave) !== textoCrudo);
      }
      escribir(clave, textoCrudo);
      ultimoRespaldo = clave;
      return clave;
    } catch {
      throw new Error(t('error.almacenamiento'));
    }
  }

  function escribirMapa(mapa, preservadas = {}) {
    if (!storage) throw new Error(t('error.almacenamiento'));
    const combinado = { ...preservadas, ...mapa };
    escribir(claveStorage, JSON.stringify(combinado));
  }

  function idLibre(mapa, preservadas) {
    let cand;
    do {
      cand = generarId('p');
    } while (
      Object.prototype.hasOwnProperty.call(mapa, cand)
      || Object.prototype.hasOwnProperty.call(preservadas, cand)
    );
    return cand;
  }

  function estado() {
    const res = leerMapaSeguro();
    return {
      noCompatibles: res.noCompatibles,
      ilegible: res.ilegible,
      respaldo: ultimoRespaldo,
      error: res.error,
    };
  }

  function lista() {
    const { mapa } = leerMapaSeguro();
    return Object.values(mapa).sort((a, b) => (b.cambiada || '').localeCompare(a.cambiada || ''));
  }

  function leer(id) {
    if (typeof id !== 'string') return null;
    const { mapa } = leerMapaSeguro();
    return mapa[id] ? clonarSeguro(mapa[id]) : null;
  }

  function guardar(propuesta) {
    const { mapa, preservadas, ilegible, textoCrudo, error } = leerMapaSeguro();
    if (error) throw new Error(error);

    const idSolicitado = esObjetoPlano(propuesta) && typeof propuesta.id === 'string' && propuesta.id.trim()
      ? propuesta.id.slice(0, 64)
      : null;
    const existente = idSolicitado && Object.prototype.hasOwnProperty.call(mapa, idSolicitado)
      ? mapa[idSolicitado]
      : null;

    // Detectar conflicto si otra pestaña modificó la misma propuesta después de leerla
    let esConflicto = false;
    if (existente && esObjetoPlano(propuesta) && typeof propuesta.cambiada === 'string') {
      const baseMs = Date.parse(propuesta.cambiada);
      const extMs = Date.parse(existente.cambiada);
      if (!Number.isNaN(baseMs) && !Number.isNaN(extMs) && extMs > baseMs) {
        esConflicto = true;
      }
    }

    let ahoraMs = Date.now();
    if (existente?.cambiada) {
      const extMs = Date.parse(existente.cambiada);
      if (!Number.isNaN(extMs) && ahoraMs <= extMs) ahoraMs = extMs + 1;
    }
    const ahora = new Date(ahoraMs).toISOString();

    let idFinal = idSolicitado || idLibre(mapa, preservadas);
    if (esConflicto || Object.prototype.hasOwnProperty.call(preservadas, idFinal)) {
      idFinal = idLibre(mapa, preservadas);
    }

    const base = esObjetoPlano(propuesta)
      ? {
          formato: FORMATO_ACTUAL,
          proyecto: idProyecto,
          creada: esConflicto ? ahora : (propuesta.creada || ahora),
          ...propuesta,
          id: idFinal,
          nombre: esConflicto && typeof propuesta.nombre === 'string' && propuesta.nombre.trim()
            ? t('conflicto.sufijo', { nombre: propuesta.nombre.trim() }).slice(0, MAX_TEXTO_CORTO)
            : propuesta.nombre,
          cambiada: ahora,
        }
      : propuesta;
    const validada = validarPropuesta(base, idProyecto);

    // Si el almacenamiento estaba ilegible, apartar copia antes de sobrescribir
    if (ilegible && textoCrudo !== null) {
      apartarRespaldo(textoCrudo);
    }

    mapa[validada.id] = validada;
    escribirMapa(mapa, preservadas);
    return clonarSeguro(validada);
  }

  function borrar(id) {
    if (typeof id !== 'string') return false;
    const { mapa, preservadas, error } = leerMapaSeguro();
    if (error) throw new Error(error);
    if (!Object.prototype.hasOwnProperty.call(mapa, id)) return false;
    delete mapa[id];
    escribirMapa(mapa, preservadas);
    return true;
  }

  function exportarArchivo(propuesta) {
    const validada = validarPropuesta(propuesta, idProyecto);
    const json = JSON.stringify(validada, null, 2);
    return new Blob([json], { type: 'application/json;charset=utf-8' });
  }

  function importarArchivo(texto) {
    if (typeof texto !== 'string') throw new Error(t('error.json'));
    if (texto.length > MAX_BYTES_ARCHIVO) throw new Error(t('error.tamano'));
    let parsed;
    try {
      parsed = JSON.parse(texto);
    } catch {
      throw new Error(t('error.json'));
    }
    return validarPropuesta(parsed, idProyecto);
  }

  function enlace(propuesta, urlBase = '') {
    const validada = validarPropuesta(propuesta, idProyecto);
    const compacta = compactarParaEnlace(validada);
    const cod = comprimirTexto(JSON.stringify(compacta));
    if (cod.length > MAX_CHARS_ENLACE) throw new Error(t('error.tamano'));
    const base = String(urlBase ?? '').split('#')[0];
    return `${base}#p=${cod}`;
  }

  function desdeEnlace(url) {
    if (typeof url !== 'string' || !url) return null;
    const idx = url.indexOf('#');
    if (idx === -1) return null;
    const frag = url.slice(idx + 1);
    const params = new URLSearchParams(frag);
    const cod = params.get('p');
    if (!cod || cod.length > MAX_CHARS_ENLACE) return null;
    try {
      const texto = descomprimirTexto(cod);
      if (texto.length > MAX_BYTES_ARCHIVO) return null;
      const parsed = JSON.parse(texto);
      const expandida = expandirDesdeEnlace(parsed);
      return validarPropuesta(expandida, idProyecto);
    } catch {
      return null;
    }
  }

  return {
    idProyecto,
    claveStorage,
    leerBorrador, guardarBorrador,
    estado,
    lista,
    leer,
    guardar,
    borrar,
    exportarArchivo,
    importarArchivo,
    enlace,
    desdeEnlace,
  };
}
