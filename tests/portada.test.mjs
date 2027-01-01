import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { proyectos } from './plano-proyectos.mjs';
import { resumirProyecto } from '../src/portada/datos.js';

for (const { entrada, datos, piso } of proyectos) test(`portada de ${entrada.id}: ruta, estado y superficies`, () => {
  const resumen = resumirProyecto(entrada, datos);
  assert.equal(resumen.id, datos.proyecto.id);
  assert.equal(resumen.ruta, `./${entrada.id}/`);
  assert.equal(resumen.estado, entrada.estado);
  assert.ok(Math.abs(resumen.m2Interior - piso.superficies().totalInterior) < 1e-9);
  const terrazas = datos.espacios.filter(e => e.exterior);
  const exterior = terrazas.reduce((s, e) => s + piso.areaEspacio(e.id), 0);
  assert.ok(Math.abs(resumen.m2Terraza - exterior) < 1e-9);
  assert.equal(resumen.numEstancias, datos.espacios.filter(e => !e.exterior && !e.parteDe).length);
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
