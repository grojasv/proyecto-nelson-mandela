import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { crearPiso } from '../src/nucleo/piso.js';
import { resumirProyecto } from '../src/portada/datos.js';

const indice = JSON.parse(fs.readFileSync(new URL('../proyectos/indice.json', import.meta.url), 'utf8'));
const datos = JSON.parse(fs.readFileSync(new URL('../proyectos/nelson-mandela/piso.json', import.meta.url), 'utf8'));

test('la portada calcula las métricas de cada proyecto a partir de sus datos reales', () => {
  assert.ok(Array.isArray(indice) && indice.length >= 1);
  const entrada = indice[0];
  const resumen = resumirProyecto(entrada, datos);
  const piso = crearPiso(datos);
  const sup = piso.superficies();

  assert.equal(resumen.id, 'nelson-mandela');
  assert.equal(resumen.ruta, './nelson-mandela/');
  assert.ok(Math.abs(resumen.m2Interior - sup.totalInterior) < 1e-9);
  assert.ok(Math.abs(resumen.m2Terraza - piso.areaEspacio('terraza')) < 1e-9);
  assert.ok(resumen.numEstancias >= 8);
});

test('portada tiene noindex, icono SVG propio y robots.txt que deja leer el noindex', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('name="robots" content="noindex'));
  assert.ok(html.includes('/icono.svg'));
  assert.ok(html.includes('/src/portada/index.js'));

  const robots = fs.readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8');
  assert.doesNotMatch(robots, /Disallow: *\//); // bloquear el rastreo impediría leer el noindex

  const icono = fs.readFileSync(new URL('../public/icono.svg', import.meta.url), 'utf8');
  assert.ok(icono.trim().startsWith('<svg') && icono.includes('viewBox'));

  const textosPortada = fs.readFileSync(new URL('../src/i18n/es/portada.js', import.meta.url), 'utf8');
  assert.equal(textosPortada.includes('1:1'), false, 'la portada no debe mostrar 1:1');
  assert.equal(textosPortada.includes('Archivo de proyectos'), false, 'la portada no debe sonar a estudio de arquitectura');
  assert.ok(textosPortada.includes("'proyecto.abrir': 'Abrir'"), 'el botón principal debe decir Abrir');
});
