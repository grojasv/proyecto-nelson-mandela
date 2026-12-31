import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { crearPiso } from '../src/nucleo/piso.js';
import { exportarDXF, exportarPDF, exportarGLB } from '../src/exportar/index.js';
import { PT_POR_METRO, A3_ANCHO_MM, A3_ALTO_MM, PT_POR_MM } from '../src/exportar/pdf.js';

const datos = JSON.parse(fs.readFileSync(new URL('../proyectos/nelson-mandela/piso.json', import.meta.url), 'utf8'));
const piso = crearPiso(datos);
const medidasEjemplo = [
  { id: 'm1', a: [0, 2, 0], b: [2.856, 2, 0], nota: 'Ancho libre salón' },
  { id: 'm2', a: [0, 7.4, 0], b: [3.33, 7.4, 0], nota: 'Frente encimera' },
];

test('exportarDXF genera DXF AC1021 en metros ($INSUNITS = 6), capas en español, tildes y sin autor', () => {
  const dxf = exportarDXF(piso, { muebles: true, medidas: medidasEjemplo });
  assert.ok(dxf.includes('$ACADVER\n1\nAC1021'));
  assert.ok(dxf.includes('$INSUNITS\n70\n6'));
  for (const capa of ['MUROS', 'PILARES', 'HUECOS', 'PUERTAS', 'FALSO_TECHO', 'COCINA_Y_BANOS', 'MUEBLES', 'TEXTOS', 'COTAS', 'MEDIDAS']) {
    assert.ok(dxf.includes(`\n2\n${capa}\n`), `falta capa ${capa}`);
  }
  assert.ok(dxf.includes('LWPOLYLINE'));
  assert.ok(dxf.includes('DIMENSION'));
  assert.ok(dxf.includes('Salón comedor'));
  assert.ok(dxf.includes('Baño 1'));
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

  // Con 6 medidas debe generar automáticamente una segunda hoja A3
  const muchas = Array.from({ length: 6 }, (_, i) => ({
    id: `m${i}`, a: [0.5, 1 + i * 0.5, 0], b: [2.5, 1 + i * 0.5, 0], nota: `Medida ${i + 1}`,
  }));
  const pdf2 = exportarPDF(piso, { muebles: false, medidas: muchas });
  const texto2 = Buffer.from(pdf2).toString('latin1');
  assert.ok(texto2.includes('/Count 2'), 'debe crear 2 hojas con muchas medidas');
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
