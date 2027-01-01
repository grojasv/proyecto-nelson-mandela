import test from 'node:test';
import indice from '../proyectos/indice.json' with { type: 'json' };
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
    _mapa: mapa,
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

for (const { id } of indice) test(id + ': ida y vuelta completa en almacenamiento, archivo y enlace comprimido conservando cambios y campos desconocidos', async () => {
  const alm = crearAlmacen(id, crearStorageMemoria());
  const guardada = alm.guardar({ ...ejemplo, proyecto: id });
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
  const base = `https://ejemplo.local/${id}/`;
  const url = alm.enlace(guardada, base);
  assert.ok(url.startsWith(base + '#p='));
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

test('conserva intactas entradas propuesta/2 al guardar y borrar, e informa en estado()', () => {
  const storage = crearStorageMemoria();
  const alm = crearAlmacen('nelson-mandela', storage);
  const futura = {
    formato: 'propuesta/2',
    proyecto: 'nelson-mandela',
    id: 'prop-v2',
    nombre: 'Reforma con tabiques v2',
    reforma: { demoliciones: ['tabique-salon-cocina'], presupuesto: { moneda: 'EUR' } },
  };
  storage.setItem(alm.claveStorage, JSON.stringify({ 'prop-v2': futura }));

  assert.equal(alm.lista().length, 0);
  assert.equal(alm.estado().noCompatibles, 1);
  assert.equal(alm.estado().ilegible, false);

  // Guardar otra propuesta v1 no debe eliminar ni alterar propuesta/2
  const guardada = alm.guardar(ejemplo);
  assert.equal(alm.lista().length, 1);
  assert.equal(alm.estado().noCompatibles, 1);
  const crudo1 = JSON.parse(storage.getItem(alm.claveStorage));
  assert.deepEqual(crudo1['prop-v2'], futura);
  assert.ok(crudo1[guardada.id]);

  // Borrar la propuesta v1 tampoco debe eliminar propuesta/2
  assert.equal(alm.borrar(guardada.id), true);
  assert.equal(alm.borrar('prop-v2'), false);
  const crudo2 = JSON.parse(storage.getItem(alm.claveStorage));
  assert.deepEqual(crudo2['prop-v2'], futura);
  assert.equal(crudo2[guardada.id], undefined);

  // Incluso si alguien intenta guardar con el mismo id que propuesta/2, no sobrescribe propuesta/2
  const colision = alm.guardar({ ...ejemplo, id: 'prop-v2', nombre: 'Intento colisión' });
  assert.notEqual(colision.id, 'prop-v2');
  const crudo3 = JSON.parse(storage.getItem(alm.claveStorage));
  assert.deepEqual(crudo3['prop-v2'], futura);
  assert.equal(crudo3[colision.id].nombre, 'Intento colisión');
});

test('con JSON ilegible o no-objeto en localStorage, aparta copia en otra clave antes de escribir', () => {
  const storage = crearStorageMemoria();
  const alm = crearAlmacen('nelson-mandela', storage);
  const basura = '{"prop-rota": [sin cerrar';
  storage.setItem(alm.claveStorage, basura);

  assert.equal(alm.lista().length, 0);
  assert.equal(alm.estado().ilegible, true);

  // Al guardar, aparta una copia exacta antes de escribir el nuevo mapa
  const guardada = alm.guardar(ejemplo);
  assert.equal(alm.lista().length, 1);
  assert.equal(alm.estado().ilegible, false);
  const claveRespaldo = alm.estado().respaldo;
  assert.ok(claveRespaldo && claveRespaldo !== alm.claveStorage);
  assert.equal(storage.getItem(claveRespaldo), basura);
  assert.equal(alm.leer(guardada.id).nombre, ejemplo.nombre);

  // Un segundo JSON ilegible distinto no debe sobrescribir el primer respaldo
  const basura2 = '[1, 2, 3]';
  storage.setItem(alm.claveStorage, basura2);
  assert.equal(alm.estado().ilegible, true);
  alm.guardar({ ...ejemplo, id: 'p-otra', nombre: 'Segunda' });
  const claveRespaldo2 = alm.estado().respaldo;
  assert.notEqual(claveRespaldo2, claveRespaldo);
  assert.equal(storage.getItem(claveRespaldo), basura);
  assert.equal(storage.getItem(claveRespaldo2), basura2);
  // Si falla el respaldo (storage lleno), NO debe sobrescribir la clave principal ilegible
  const storageLleno = crearStorageMemoria();
  storageLleno.setItem(alm.claveStorage, basura);
  const storageFallaEscritura = {
    getItem: (k) => storageLleno.getItem(k),
    setItem: () => { throw new Error('QuotaExceededError'); },
    removeItem: (k) => storageLleno.removeItem(k),
  };
  const almLleno = crearAlmacen('nelson-mandela', storageFallaEscritura);
  assert.throws(() => almLleno.guardar(ejemplo), /lleno o bloqueado/);
  assert.equal(storageLleno.getItem(alm.claveStorage), basura);
});

test('dos pestañas abiertas guardando a la vez no pierden datos ni sobrescriben en silencio', () => {
  const storage = crearStorageMemoria();
  const pestanaA = crearAlmacen('nelson-mandela', storage);
  const pestanaB = crearAlmacen('nelson-mandela', storage);

  // Caso 1: guardan propuestas distintas sobre el mismo almacenamiento
  const pA = pestanaA.guardar({ ...ejemplo, id: 'p-a', nombre: 'Desde pestaña A' });
  const pB = pestanaB.guardar({ ...ejemplo, id: 'p-b', nombre: 'Desde pestaña B' });
  assert.equal(pestanaA.lista().length, 2);
  assert.equal(pestanaB.leer(pA.id).nombre, 'Desde pestaña A');
  assert.equal(pestanaA.leer(pB.id).nombre, 'Desde pestaña B');

  // Caso 2: ambas pestañas leen la misma propuesta y guardan cambios concurrentes
  const copiaA = pestanaA.leer('p-a');
  const copiaB = pestanaB.leer('p-a');
  const guardadaA = pestanaA.guardar({ ...copiaA, nombre: 'Editada en A', notas: 'Nota A' });
  assert.equal(guardadaA.id, 'p-a');

  // Pestaña B intenta guardar usando su copia antigua (cambiada anterior a la de A)
  const guardadaB = pestanaB.guardar({ ...copiaB, nombre: 'Editada en B', notas: 'Nota B' });
  assert.notEqual(guardadaB.id, 'p-a', 'debe guardar una copia aparte para no pisar la edición de pestaña A');
  assert.equal(pestanaA.leer('p-a').notas, 'Nota A');
  assert.equal(pestanaA.leer(guardadaB.id).notas, 'Nota B');
  assert.equal(pestanaA.lista().length, 3);
});

test('ni una escritura silenciosa ni un almacén inaccesible confirman el guardado',()=>{
  for (const storage of [null,{getItem:()=>null,setItem(){}}, {getItem:()=>null,setItem(){ throw Error(); }}]) {
    const a=crearAlmacen(ejemplo.proyecto,storage);
    assert.throws(()=>a.guardar(ejemplo),/lleno o bloqueado/);
    assert.throws(()=>a.guardarBorrador(ejemplo.medidas),/lleno o bloqueado/);
    assert.equal(a.desdeEnlace(a.enlace(ejemplo)).nombre,ejemplo.nombre);
  }
});

test('borrador local por proyecto, independiente de propuestas y enlaces',()=>{
  const storage=crearStorageMemoria();
  const a=crearAlmacen(ejemplo.proyecto,storage);
  a.guardar(ejemplo);
  a.guardarBorrador(ejemplo.medidas.slice(1));
  assert.deepEqual(crearAlmacen('otro',storage).leerBorrador(),[]);
  assert.deepEqual(crearAlmacen(ejemplo.proyecto,storage).leerBorrador(),ejemplo.medidas.slice(1));
  assert.deepEqual(a.desdeEnlace(a.enlace(ejemplo)).medidas,ejemplo.medidas);
  a.guardarBorrador([]);
  assert.deepEqual(a.leerBorrador(),[]);
  assert.deepEqual(a.leer(ejemplo.id).medidas,ejemplo.medidas);
});

test('el borrador es de una variante y una posición; el antiguo, sin posición, pasa a la primera que se abre',()=>{
  const storage=crearStorageMemoria(), a=crearAlmacen(ejemplo.proyecto,storage), [uno,...resto]=ejemplo.medidas;
  const isla={variante:'abierta',posicion:'isla'}, peninsula={variante:'abierta',posicion:'peninsula'}, clave='arq:medidas:v1:'+ejemplo.proyecto;
  a.guardarBorrador([uno],{}); a.guardarBorrador(resto,isla);
  assert.deepEqual([{},isla,peninsula].map(v=>a.leerBorrador(v)),[[uno],resto,[]]);
  a.guardarBorrador([],isla);
  storage.setItem(clave+':abierta',storage.getItem(clave));
  assert.deepEqual([peninsula,isla,peninsula].map(v=>a.leerBorrador(v)),[[uno],[],[uno]]);
  assert.equal(storage.getItem(clave+':abierta'),null);
  storage.setItem(clave+':abierta','{roto'); assert.deepEqual(a.leerBorrador(isla),[]);
  assert.equal(storage.getItem(clave+':abierta'),'{roto');
});
