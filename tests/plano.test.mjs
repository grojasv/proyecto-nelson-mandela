import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { crearPiso, dentroPoligono } from '../src/nucleo/piso.js';
import {
  cajaPiso,
  solidosEnCorte,
  geometriaHueco,
  cotasInterioresEspacio,
  cotasExteriores,
  puntoEntradaEspacio,
  puntosIman2D,
  resumenAlturas,
} from '../src/plano/geometria.js';

const datos = JSON.parse(fs.readFileSync(new URL('../proyectos/nelson-mandela/piso.json', import.meta.url), 'utf8'));
const piso = crearPiso(datos);

test('solidosEnCorte corta a z=1,20 m excluyendo antepechos y dinteles', () => {
  const corte = solidosEnCorte(piso);
  assert.ok(corte.length > 0);
  for (const s of corte) {
    assert.ok(s.z[0] < 1.2 && s.z[1] > 1.2, `sólido fuera de corte: ${s.muro}`);
  }
  // Los pilares de altura completa deben aparecer todos
  const pilaresDatos = datos.muros.filter((m) => m.tipo === 'pilar').length;
  const pilaresCorte = corte.filter((s) => s.tipo === 'pilar').length;
  assert.equal(pilaresCorte, pilaresDatos);
});

test('geometriaHueco orienta cada puerta hacia la estancia correcta con radio exacto', () => {
  for (const h of datos.huecos) {
    const geo = geometriaHueco(piso, h);
    for (const hj of geo.hojas) {
      if (hj.tipo !== 'abatible' || !hj.dibujarArco) continue;
      // Distancia bisagra -> abierto y bisagra -> cerrado iguales a la longitud de la hoja
      const dAbierto = Math.hypot(hj.abierto[0] - hj.bisagra[0], hj.abierto[1] - hj.bisagra[1]);
      const dCerrado = Math.hypot(hj.cerrado[0] - hj.bisagra[0], hj.cerrado[1] - hj.bisagra[1]);
      assert.ok(Math.abs(dAbierto - hj.len) < 1e-6, `${h.id}: radio abierto`);
      assert.ok(Math.abs(dCerrado - hj.len) < 1e-6, `${h.id}: radio cerrado`);
      // Ángulo de 90 grados exacto entre cerrado y abierto
      const vx1 = hj.cerrado[0] - hj.bisagra[0], vy1 = hj.cerrado[1] - hj.bisagra[1];
      const vx2 = hj.abierto[0] - hj.bisagra[0], vy2 = hj.abierto[1] - hj.bisagra[1];
      assert.ok(Math.abs(vx1 * vx2 + vy1 * vy2) < 1e-6, `${h.id}: no es 90°`);
      // El extremo abierto cae dentro de la estancia destino
      const hojaDato = h.hojas.find((o) => o.tipo === 'abatible');
      const destinoId = hojaDato.hacia ?? (hojaDato.haciaDentro ? h.une[0] : h.une[1]);
      if (destinoId) {
        const esp = piso.espacio.get(destinoId);
        const puntoPrueba = [
          hj.bisagra[0] + (hj.abierto[0] - hj.bisagra[0]) * 0.5,
          hj.bisagra[1] + (hj.abierto[1] - hj.bisagra[1]) * 0.5,
        ];
        assert.ok(dentroPoligono(esp.poligono, ...puntoPrueba), `${h.id} no abre hacia ${destinoId}`);
      }
    }
  }
});

test('cotasInterioresEspacio obtiene luces reales sin depender de constantes fijas', () => {
  const estar = cotasInterioresEspacio(piso.espacio.get('estar'));
  assert.ok(Math.abs(estar.ancho - 2.856) < 1e-3, `estar ancho ${estar.ancho}`);
  assert.ok(Math.abs(estar.largo - 6.094) < 1e-3, `estar largo ${estar.largo}`);

  const cocina = cotasInterioresEspacio(piso.espacio.get('cocina'));
  assert.ok(Math.abs(cocina.ancho - 4.13) < 1e-3);
  assert.ok(Math.abs(cocina.largo - (8.033 - 6.174)) < 1e-3);

  const d3 = cotasInterioresEspacio(piso.espacio.get('dormitorio3'));
  assert.ok(Math.abs(d3.ancho - (5.391 - 2.936)) < 1e-3);
  assert.ok(Math.abs(d3.largo - 5.113) < 1e-3);
});

test('puntoEntradaEspacio cae dentro de cada estancia y despejado de obstáculos', () => {
  const obs = piso.obstaculos({ muebles: false });
  for (const e of datos.espacios) {
    if (e.parteDe) continue;
    const pt = puntoEntradaEspacio(piso, e);
    assert.ok(dentroPoligono(e.poligono, pt[0], pt[1]), `${e.id}: fuera del polígono`);
    for (const { caja: [x0, y0, x1, y1] } of obs) {
      const d = Math.hypot(Math.max(x0 - pt[0], 0, pt[0] - x1), Math.max(y0 - pt[1], 0, pt[1] - y1));
      assert.ok(d >= 0.15, `${e.id}: punto entrada demasiado cerca de obstáculo (${d})`);
    }
  }
});

test('cajaPiso, cotasExteriores, puntosIman2D y resumenAlturas son coherentes', () => {
  const [minX, minY, maxX, maxY] = cajaPiso(piso);
  assert.ok(maxX - minX > 10 && maxY - minY > 9);

  const ext = cotasExteriores(piso);
  assert.ok(Math.abs(ext.anchoTotal - (10.622 - (-0.213))) < 1e-3);
  assert.ok(ext.cadenaNorte.length >= 5);

  const imanes = puntosIman2D(piso);
  assert.ok(imanes.length > 30);
  assert.ok(imanes.every((q) => q.p[2] === 0 && datos.fuentes[q.fuente]));

  const alturas = resumenAlturas(piso);
  assert.ok(alturas.some((a) => Math.abs(a.z - 2.6) < 1e-3));
  assert.ok(alturas.some((a) => Math.abs(a.z - 2.3) < 1e-3));
  assert.ok(alturas.some((a) => Math.abs(a.z - 2.16) < 1e-3));
});
