import test from 'node:test';
import assert from 'node:assert/strict';
import {
  crearAlmacen,
  validarPropuesta,
  migrarPropuesta,
  FORMATO_ACTUAL,
} from '../src/propuestas/index.js';
import { comprimirTexto, descomprimirTexto } from '../src/propuestas/compresion.js';

function crearStorageMemoria({ lleno = false, bloqueado = false } = {}) {
  const mapa = new Map();
  return {
    getItem(k) {
      if (bloqueado) throw new Error('SecurityError');
      return mapa.has(k) ? mapa.get(k) : null;
    },
    setItem(k, v) {
      if (bloqueado) throw new Error('SecurityError');
      if (lleno) throw new Error('QuotaExceededError');
      mapa.set(k, String(v));
    },
    removeItem(k) { mapa.delete(k); },
  };
}

const ejemplo = {
  formato: 'propuesta/1',
  proyecto: 'nelson-mandela',
  id: 'prop-cocina',
  nombre: 'Cocina abierta con península',
  creada: '2026-12-31T10:00:00.000Z',
  cambiada: '2026-12-31T10:00:00.000Z',
  notas: 'Comprobar pilar junto al paso de cocina. ¿Cabe lavavajillas de 60 cm?',
  medidas: [
    { id: 'm1', a: [0, 6.174, 0], b: [4.13, 6.174, 0], nota: 'Largo cocina', etiquetaFutura: 'cocina' },
    { id: 'm2', a: [0.669, 6.094, 0], b: [2.492, 6.094, 0], nota: 'Paso al salón' },
  ],
  vistas: [
    {
      id: 'v1',
      nombre: 'Entrada cocina',
      modo: 'dentro',
      camara: { p: [2.35, 6.55, 1.6], rumbo: 3.1, cabeceo: -0.1 },
      muebles: true,
      campoFuturoVista: 42,
    },
  ],
  cambios: [{ tipo: 'demoler', objetivo: 'tabique-salon-cocina', parcial: true }],
  campoFuturo: { versionExtra: 2, etiquetas: ['reforma', 'cocina'] },
};

test('ida y vuelta completa en almacenamiento, archivo y enlace comprimido conservando cambios y campos desconocidos', async () => {
  const alm = crearAlmacen('nelson-mandela', crearStorageMemoria());
  const guardada = alm.guardar(ejemplo);
  assert.equal(guardada.formato, FORMATO_ACTUAL);
  assert.equal(alm.lista().length, 1);
  assert.deepEqual(alm.leer(guardada.id).cambios, ejemplo.cambios);
  assert.deepEqual(alm.leer(guardada.id).campoFuturo, ejemplo.campoFuturo);
  assert.equal(alm.leer(guardada.id).medidas[0].etiquetaFutura, 'cocina');
  assert.equal(alm.leer(guardada.id).vistas[0].campoFuturoVista, 42);

  // Archivo Blob -> texto -> importarArchivo
  const blob = alm.exportarArchivo(guardada);
  const texto = await blob.text();
  const imp = alm.importarArchivo(texto);
  assert.equal(imp.nombre, ejemplo.nombre);
  assert.deepEqual(imp.medidas, guardada.medidas);
  assert.deepEqual(imp.vistas, guardada.vistas);
  assert.deepEqual(imp.cambios, ejemplo.cambios);
  assert.deepEqual(imp.campoFuturo, ejemplo.campoFuturo);

  // Enlace comprimido en fragmento #
  const url = alm.enlace(guardada, 'https://ejemplo.local/nelson-mandela/');
  assert.ok(url.startsWith('https://ejemplo.local/nelson-mandela/#p='));
  // Comprueba que comprime respecto al JSON plano en base64
  const jsonPlano = JSON.stringify(guardada);
  const frag = url.split('#p=')[1];
  assert.ok(frag.length < jsonPlano.length, `fragmento (${frag.length}) no más corto que JSON (${jsonPlano.length})`);

  const desdeUrl = alm.desdeEnlace(url);
  assert.ok(desdeUrl);
  assert.equal(desdeUrl.nombre, ejemplo.nombre);
  assert.deepEqual(desdeUrl.medidas, guardada.medidas);
  assert.deepEqual(desdeUrl.vistas, guardada.vistas);
  assert.deepEqual(desdeUrl.cambios, ejemplo.cambios);
  assert.deepEqual(desdeUrl.campoFuturo, ejemplo.campoFuturo);

  // Borrado y ausencia
  assert.equal(alm.borrar(guardada.id), true);
  assert.equal(alm.leer(guardada.id), null);
  assert.equal(alm.lista().length, 0);
});

test('rechaza datos malos, tamaños abusivos, proyectos ajenos, números no finitos y enlaces corruptos', () => {
  const alm = crearAlmacen('nelson-mandela', crearStorageMemoria());

  // JSON inválido y demasiado grande
  assert.throws(() => alm.importarArchivo('{no json'));
  assert.throws(() => alm.importarArchivo('x'.repeat(600 * 1024)));

  // Proyecto equivocado
  assert.throws(() => alm.importarArchivo(JSON.stringify({ ...ejemplo, proyecto: 'otro-piso' })), /otro proyecto/);

  // Formato incompatible o futuro
  assert.throws(() => alm.importarArchivo(JSON.stringify({ ...ejemplo, formato: 'propuesta/99' })));
  assert.throws(() => alm.importarArchivo(JSON.stringify({ ...ejemplo, formato: 'desconocido/1' })));

  // Números no finitos o fuera de rango
  assert.throws(() => validarPropuesta({
    ...ejemplo,
    medidas: [{ id: 'm', a: [NaN, 0, 0], b: [1, 0, 0] }],
  }, 'nelson-mandela'));
  assert.throws(() => validarPropuesta({
    ...ejemplo,
    medidas: [{ id: 'm', a: [Infinity, 0, 0], b: [1, 0, 0] }],
  }, 'nelson-mandela'));
  assert.throws(() => validarPropuesta({
    ...ejemplo,
    medidas: [{ id: 'm', a: [999999, 0, 0], b: [1, 0, 0] }],
  }, 'nelson-mandela'));

  // Tipos incorrectos
  assert.throws(() => validarPropuesta({ ...ejemplo, medidas: 'no-array' }, 'nelson-mandela'));
  assert.throws(() => validarPropuesta({ ...ejemplo, cambios: { mal: true } }, 'nelson-mandela'));
  assert.throws(() => validarPropuesta({ ...ejemplo, notas: 12345 }, 'nelson-mandela'));

  // Contaminación de prototipo neutralizada
  const malicioso = JSON.parse('{"formato":"propuesta/1","proyecto":"nelson-mandela","nombre":"Prueba","__proto__":{"contaminado":true},"medidas":[],"vistas":[],"cambios":[]}');
  const limpio = validarPropuesta(malicioso, 'nelson-mandela');
  assert.equal(({}).contaminado, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(limpio, '__proto__'), false);

  // Enlaces sin fragmento, rotos o de otro proyecto devuelven null sin reventar
  assert.equal(alm.desdeEnlace('https://ejemplo.local/nelson-mandela/'), null);
  assert.equal(alm.desdeEnlace('https://ejemplo.local/#p=!!!basura!!!'), null);
  assert.equal(alm.desdeEnlace('https://ejemplo.local/#p=AQIDBAUG'), null);
  const almOtro = crearAlmacen('otro-piso', crearStorageMemoria());
  const urlAjena = almOtro.enlace({ ...ejemplo, proyecto: 'otro-piso' }, 'https://ejemplo.local/');
  assert.equal(alm.desdeEnlace(urlAjena), null);
});

test('migración desde propuesta/0 a propuesta/1 y manejo de almacenamiento lleno o bloqueado', () => {
  const v0 = migrarPropuesta({
    formato: 'propuesta/0',
    proyecto: 'nelson-mandela',
    nombre: 'Borrador antiguo',
    medidas: [],
    vistas: [],
  });
  assert.equal(v0.formato, 'propuesta/1');
  assert.deepEqual(v0.cambios, []);

  // Almacenamiento lleno
  const almLleno = crearAlmacen('nelson-mandela', crearStorageMemoria({ lleno: true }));
  assert.throws(() => almLleno.guardar(ejemplo), /lleno o bloqueado/);

  // Almacenamiento bloqueado (modo privado estricto)
  const almBloq = crearAlmacen('nelson-mandela', crearStorageMemoria({ bloqueado: true }));
  assert.deepEqual(almBloq.lista(), []);
  assert.throws(() => almBloq.guardar(ejemplo), /lleno o bloqueado/);
});

test('compresión LZSS preserva tildes, ñ, m² y cadenas repetitivas con fidelidad bit a bit', () => {
  const texto = 'Salón comedor 17,22 m² · Baño 1 ±3 cm · '.repeat(12);
  const cod = comprimirTexto(texto);
  assert.ok(cod.length < texto.length * 0.5);
  assert.equal(descomprimirTexto(cod), texto);
});
