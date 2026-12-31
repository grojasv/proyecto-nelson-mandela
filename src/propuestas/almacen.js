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
  if (profundidad > 12) return null;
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
export function crearAlmacen(idProyecto, storage = globalThis.localStorage) {
  const claveStorage = `arq:propuestas:v1:${idProyecto}`;

  function leerMapaSeguro() {
    if (!storage) return { mapa: {}, error: t('error.almacenamiento') };
    try {
      const texto = storage.getItem(claveStorage);
      if (!texto) return { mapa: {}, error: null };
      const crudo = JSON.parse(texto);
      if (!esObjetoPlano(crudo)) return { mapa: {}, error: null };
      const mapa = {};
      for (const [id, item] of Object.entries(crudo)) {
        if (CLAVES_PROHIBIDAS.has(id)) continue;
        try {
          const validada = validarPropuesta(item, idProyecto);
          mapa[validada.id] = validada;
        } catch {
          // Ignorar entradas dañadas individuales sin romper las demás
        }
      }
      return { mapa, error: null };
    } catch {
      return { mapa: {}, error: t('error.almacenamiento') };
    }
  }

  function escribirMapa(mapa) {
    if (!storage) throw new Error(t('error.almacenamiento'));
    try {
      storage.setItem(claveStorage, JSON.stringify(mapa));
    } catch {
      throw new Error(t('error.almacenamiento'));
    }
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
    const ahora = new Date().toISOString();
    const base = esObjetoPlano(propuesta)
      ? {
          formato: FORMATO_ACTUAL,
          proyecto: idProyecto,
          id: propuesta.id || generarId('p'),
          creada: propuesta.creada || ahora,
          ...propuesta,
          cambiada: ahora,
        }
      : propuesta;
    const validada = validarPropuesta(base, idProyecto);
    const { mapa, error } = leerMapaSeguro();
    if (error && !storage) throw new Error(error);
    mapa[validada.id] = validada;
    escribirMapa(mapa);
    return clonarSeguro(validada);
  }

  function borrar(id) {
    if (typeof id !== 'string') return false;
    const { mapa } = leerMapaSeguro();
    if (!Object.prototype.hasOwnProperty.call(mapa, id)) return false;
    delete mapa[id];
    escribirMapa(mapa);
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
