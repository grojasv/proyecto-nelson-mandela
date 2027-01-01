import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { proyectos } from './plano-proyectos.mjs';
import * as THREE from 'three';
import { crearPiso } from '../src/nucleo/piso.js';
import { exportarDXF, exportarPDF, exportarGLB, nombreArchivo } from '../src/exportar/index.js';
import { PT_POR_METRO, A3_ANCHO_MM, A3_ALTO_MM, PT_POR_MM } from '../src/exportar/pdf.js';

const { datos } = proyectos.find(p => p.entrada.id === 'nelson-mandela');
const piso = crearPiso(datos);
const medidasEjemplo = [
  { id: 'm1', a: [0, 2, 0], b: [2.856, 2, 0], nota: 'Ancho libre salón' },
  { id: 'm2', a: [0, 7.4, 0], b: [3.33, 7.4, 0], nota: 'Frente encimera' },
];

for (const { entrada, piso } of proyectos) test(entrada.id + ': exportarDXF genera DXF AC1021 en metros ($INSUNITS = 6), capas en español, tildes y sin autor', () => {
  const dxf = exportarDXF(piso, { muebles: true, medidas: medidasEjemplo });
  assert.ok(dxf.includes('$ACADVER\n1\nAC1021'));
  assert.ok(dxf.includes('$INSUNITS\n70\n6'));
  for (const capa of ['MUROS', 'PILARES', 'HUECOS', 'PUERTAS', 'FALSO_TECHO', 'COCINA_Y_BANOS', 'MUEBLES', 'TEXTOS', 'COTAS', 'MEDIDAS']) {
    assert.ok(dxf.includes(`\n2\n${capa}\n`), `falta capa ${capa}`);
  }
  assert.ok(dxf.includes('LWPOLYLINE'));
  assert.ok(dxf.includes('DIMENSION'));
  assert.doesNotMatch(dxf, /NaN|Infinity|undefined/);
  if (entrada.id === 'nelson-mandela') {
    assert.ok(dxf.includes('Salón comedor'));
    assert.ok(dxf.includes('Baño 1'));
  }
  const pdf = Buffer.from(exportarPDF(piso, { muebles: true })).toString('latin1');
  assert.match(pdf, /%PDF-1.4/);
  assert.doesNotMatch(pdf, /NaN|Infinity|undefined/);
  assert.ok(dxf.includes('m²'));
  assert.ok(dxf.includes('COMPROBAR EN OBRA'));
  assert.equal(dxf.includes('$LASTSAVEDBY'), false);
  assert.equal(dxf.includes('/Users/'), false);
});

test('exportarPDF genera PDF vectorial A3 apaisado a escala exacta 1:50 con fuentes incrustadas y segunda hoja si hace falta', () => {
  const pdf1 = exportarPDF(piso, { muebles: true, medidas: medidasEjemplo, nombre: 'Cocina actual' });
  assert.ok(pdf1 instanceof Uint8Array);
  const texto1 = Buffer.from(pdf1).toString('latin1');

  assert.ok(texto1.startsWith('%PDF-1.4'));
  const anchoPt = (A3_ANCHO_MM * PT_POR_MM).toFixed(4);
  const altoPt = (A3_ALTO_MM * PT_POR_MM).toFixed(4);
  assert.ok(texto1.includes(`/MediaBox [0 0 ${anchoPt} ${altoPt}]`), 'MediaBox A3 apaisado');
  assert.ok(Math.abs(PT_POR_METRO - (20 * 72) / 25.4) < 1e-9, 'escala exacta 1:50');
  assert.ok(texto1.includes('/FontFile2'));
  assert.ok(texto1.includes('/HankenGrotesk-Regular'));
  assert.ok(texto1.includes('/IBMPlexMono-Regular'));
  assert.ok(texto1.includes('/ToUnicode'), 'debe incluir CMap ToUnicode para el signo menos «−»');
  assert.ok(texto1.includes('\\201'), 'debe usar el signo menos tipográfico en las diferencias negativas');
  assert.ok(texto1.includes('intercambiadas'), 'debe incluir las notas de piso.superficies() bajo el cuadro');
  assert.ok(texto1.includes('/Count 1'));
  assert.equal(texto1.includes('/Author'), false);
  assert.equal(texto1.includes('/Creator'), false);
  assert.equal(texto1.includes('/Users/'), false);

  // Con 40 medidas debe generar automáticamente una segunda hoja A3
  const muchas = Array.from({ length: 40 }, (_, i) => ({
    id: `m${i}`, a: [0.5, 1 + i * 0.5, 0], b: [2.5, 1 + i * 0.5, 0], nota: `Medida ${i + 1}`,
  }));
  const pdf2 = exportarPDF(piso, { muebles: false, medidas: muchas });
  const texto2 = Buffer.from(pdf2).toString('latin1');
  assert.ok(texto2.includes('/Count 2'), 'debe crear 2 hojas con muchas medidas');
});

test('exportarPDF y exportarDXF distinguen Estado actual frente a propuesta con nombre y notas largas', () => {
  // Sin propuesta (ni siquiera si alguien pasa nombre igual al del proyecto) debe decir Estado actual
  const pdfActual = exportarPDF(piso, { muebles: false, medidas: medidasEjemplo, nombre: datos.proyecto.nombre });
  const txtActual = Buffer.from(pdfActual).toString('latin1');
  assert.ok(txtActual.includes('(Estado actual)'), 'sin propuesta debe rotular Estado actual');
  assert.equal(txtActual.includes('Propuesta: Nelson Mandela'), false, 'nunca debe escribir Propuesta: Nelson Mandela');
  assert.equal(txtActual.includes('Diferencia de altura'), false, 'no debe enseñar Diferencia de altura si es 0');
  assert.equal(txtActual.includes('Vertical'), false, 'no debe escribir Vertical en medidas');

  const dxfActual = exportarDXF(piso, { muebles: false, medidas: medidasEjemplo, nombre: datos.proyecto.nombre });
  assert.ok(dxfActual.includes('Estado actual'));
  assert.equal(dxfActual.includes('Propuesta: Nelson Mandela'), false);
  assert.equal(dxfActual.includes('diferencia de altura'), false);

  // Con propuesta (nombre + notas largas con saltos de línea) y medida con desnivel
  const notasLargas = [
    'Abrir la cocina hacia el salón manteniendo el pilar junto al tabique oeste.',
    '',
    'Puntos a revisar en obra antes de pedir presupuesto:',
    '- Comprobar paso de bajantes junto al baño 2 y la columna de la cocina.',
    '- Confirmar hueco real del lavavajillas (60 cm libres) y altura bajo encimera.',
    '- Verificar apertura de la puerta del dormitorio 3 frente al armario previsto.',
    '- Revisar falsos techos de vestíbulo, distribuidor y baños para paso de conductos.',
    '',
    'Acabados previstos:',
    'Mantener suelo de roble en zona de estar y dormitorios; estudiar gres continuo en cocina y zona de paso si se derriba el tabique de separación.',
    'Confirmar también la cota exacta desde el suelo hasta el antepecho de las ventanas norte para elegir cortinas y radiadores.',
    '',
    'Siguientes pasos con el técnico:',
    '1. Medición con láser de todos los huecos de fachada y puertas interiores.',
    '2. Comprobación de carga del tabique entre salón y cocina.',
    '3. Presupuesto cerrado de carpintería y mobiliario de cocina con cotas definitivas.',
  ].join('\n');
  const medidasConDesnivel = [
    ...medidasEjemplo,
    { id: 'm3', a: [1, 2, 0], b: [1, 2, 2.6], nota: 'Altura libre salón' },
  ];
  const prop = { nombre: 'Cocina abierta al salón', notas: notasLargas };

  const pdfProp = exportarPDF(piso, { muebles: true, medidas: medidasConDesnivel, propuesta: prop });
  const txtProp = Buffer.from(pdfProp).toString('latin1');
  assert.ok(txtProp.includes('Propuesta: Cocina abierta al sal'), 'debe incluir nombre de propuesta');
  assert.ok(txtProp.includes('Notas de la propuesta'), 'debe incluir sección de notas');
  assert.ok(txtProp.includes('Puntos a revisar en obra'), 'debe incluir texto de las notas');
  assert.ok(txtProp.includes('Presupuesto cerrado'), 'debe incluir el final de las notas largas');
  assert.ok(txtProp.includes('Diferencia de altura: 2,60 m'), 'debe mostrar Diferencia de altura cuando es > 0');
  assert.ok(txtProp.includes('/Count 2'), 'notas largas deben pasar a la segunda hoja');

  const dxfProp = exportarDXF(piso, { muebles: true, medidas: medidasConDesnivel, propuesta: prop });
  assert.ok(dxfProp.includes('Propuesta: Cocina abierta al salón'));
  assert.ok(dxfProp.includes('Notas de la propuesta'));
  assert.ok(dxfProp.includes('Puntos a revisar en obra'));
  assert.ok(dxfProp.includes('diferencia de altura 2,60 m'));
});

test('exportarGLB exporta un THREE.Group en metros a GLB v2 válido con nombres y cotas exactas', async () => {
  const grupo = new THREE.Group();
  grupo.name = 'nelson-mandela';
  // Muro de prueba: 2.856 m de ancho (X), 2.60 m de alto (Y), 0.26 m de grosor (Z)
  const geo = new THREE.BoxGeometry(2.856, 2.6, 0.26);
  const malla = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xdddddd }));
  malla.name = 'fachada-norte-salon';
  malla.position.set(1.428, 1.3, -0.13);
  grupo.add(malla);

  const buf = await exportarGLB(grupo);
  assert.ok(buf instanceof ArrayBuffer);
  assert.ok(buf.byteLength > 200);

  // Cabecera binaria GLB: magic "glTF" (0x46546C67), versión 2
  const vista = new DataView(buf);
  assert.equal(vista.getUint32(0, true), 0x46546C67);
  assert.equal(vista.getUint32(4, true), 2);
  assert.equal(vista.getUint32(8, true), buf.byteLength);

  // Chunk JSON (offset 12: length, offset 16: type 0x4E4F534A "JSON")
  const lenJson = vista.getUint32(12, true);
  assert.equal(vista.getUint32(16, true), 0x4E4F534A);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, lenJson)));

  const nodo = gltf.nodes.find((x) => x.name === 'fachada-norte-salon');
  assert.ok(nodo, 'conserva nombre de los datos');
  const posAcc = gltf.accessors[gltf.meshes[nodo.mesh].primitives[0].attributes.POSITION];
  const ancho = posAcc.max[0] - posAcc.min[0];
  const alto = posAcc.max[1] - posAcc.min[1];
  const fondo = posAcc.max[2] - posAcc.min[2];
  assert.ok(Math.abs(ancho - 2.856) < 1e-4, `ancho GLB ${ancho}`);
  assert.ok(Math.abs(alto - 2.6) < 1e-4, `alto GLB ${alto}`);
  assert.ok(Math.abs(fondo - 0.26) < 1e-4, `fondo GLB ${fondo}`);
});

test('el archivo y el GLB llevan el nombre de la propuesta', async () => {
  assert.equal(nombreArchivo('nelson-mandela', 'Reforma salón / baño (€)'), 'nelson-mandela-reforma-salon-bano');
  assert.equal(nombreArchivo('nelson-mandela'), 'nelson-mandela');
  assert.equal(nombreArchivo('nelson-mandela', '€€'), 'nelson-mandela');
  const buf = Buffer.from(await exportarGLB(new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))), { nombre: 'Nelson Mandela', propuesta: { nombre: 'Baño', notas: 'Ñ' } }));
  const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
  const raiz = json.nodes.find((n) => n.extras?.propuesta);
  assert.equal(raiz.name, 'Nelson Mandela — Baño');
  assert.deepEqual(raiz.extras, { propuesta: 'Baño', notas: 'Ñ' });
});

test('Nelson Mandela conserva el DXF exacto con y sin mobiliario', () => {
  for (const [muebles, huella] of [[true, 'f0c304251dd0e1f6e4896ed4a9f965dd21f96b05'], [false, '7d4f53e6768070d2d00f0d803b89318e9f631429']]) {
    const dxf = exportarDXF(piso, { muebles, medidas: [] });
    assert.equal(createHash('sha1').update(dxf, 'utf8').digest('hex'), huella);
  }
});

for (const { entrada } of proyectos) test(entrada.id + ': GLB conserva giro y nombres sin alterar la escena', async () => {
  const grupo = new THREE.Group();
  grupo.name = entrada.id;
  const pieza = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  pieza.name = 'hoja';
  pieza.rotation.y = -0.1;
  grupo.add(pieza);
  const bytes = Buffer.from(await exportarGLB(grupo, { nombre: entrada.nombre }));
  const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  assert.equal(grupo.name, entrada.id);
  assert.equal(pieza.parent, grupo);
  assert.ok(json.nodes.some(n => n.name === entrada.nombre));
  const hoja = json.nodes.find(n => n.name === pieza.name);
  assert.ok(Math.abs(hoja.matrix[2] - Math.sin(0.1)) < 1e-6);
});
