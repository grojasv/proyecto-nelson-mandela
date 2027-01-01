import test from 'node:test';
import assert from 'node:assert/strict';
import { proyectos } from './plano-proyectos.mjs';
import { crearPiso, alBorde, dentroPoligono } from '../src/nucleo/piso.js';
import {
  cajaPiso,
  solidosEnCorte,
  geometriaHueco,
  cotasInterioresEspacio,
  cotasExteriores,
  puntoEntradaEspacio,
  puntosIman2D,
  carasIman2D,
  ajustarPuntoAIman2D,
  calcularEscalaGrafica,
  resumenAlturas,
  disponerAnotaciones,
} from '../src/plano/geometria.js';
import { ordenarEquipamiento, trazosMueble } from '../src/plano/simbolos.js';

const { datos } = proyectos.find(p => p.entrada.id === 'nelson-mandela');
const piso = crearPiso(datos);

for (const { entrada, datos, piso } of proyectos) test(entrada.id + ': solidosEnCorte corta a z=1,20 m excluyendo antepechos y dinteles', () => {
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

for (const { entrada, datos, piso } of proyectos) test(entrada.id + ': geometriaHueco orienta cada puerta hacia la estancia correcta con radio exacto', () => {
  for (const h of datos.huecos) {
    const geo = geometriaHueco(piso, h);
    for (const [i, hj] of geo.hojas.entries()) {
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
      const hojaDato = h.hojas[i];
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

for (const { entrada, datos, piso } of proyectos) test(entrada.id + ': puntoEntradaEspacio cae dentro de cada estancia y despejado de obstáculos', () => {
  const obs = piso.obstaculos({ muebles: false });
  for (const e of datos.espacios) {
    if (e.parteDe) continue;
    const pt = puntoEntradaEspacio(piso, e);
    assert.ok(dentroPoligono(e.poligono, pt[0], pt[1]), `${e.id}: fuera del polígono`);
    for (const { poligono } of obs) {
      const d = dentroPoligono(poligono, ...pt) ? 0 : alBorde(poligono, ...pt).d;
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

test('disponerAnotaciones coloca rótulos y cotas evitando sanitarios, muebles y arcos de puerta', () => {
  const anot = disponerAnotaciones(piso, { incluirMuebles: true });
  const solapa = (a, b) => Math.min(a[2], b[2]) > Math.max(a[0], b[0]) && Math.min(a[3], b[3]) > Math.max(a[1], b[1]);
  const sanitarios = datos.equipamiento.filter((q) => ['inodoro', 'lavabo', 'fregadero', 'placa'].includes(q.tipo));
  const sillas = datos.muebles.filter((m) => m.tipo === 'silla' || m.tipo === 'sillaTerraza');

  for (const e of datos.espacios) {
    if (e.parteDe) continue;
    const info = anot.get(e.id);
    assert.ok(info, `falta anotación de ${e.id}`);
    assert.ok(dentroPoligono(e.poligono, info.etiqueta.x, info.etiqueta.y), `${e.id}: rótulo fuera`);
    assert.equal(info.etiqueta.sobreMueble, false, `${e.id}: rótulo sobre mueble`);

    for (const q of sanitarios) {
      assert.equal(solapa(info.etiqueta.caja, q.caja), false, `${e.id}: rótulo pisa ${q.id}`);
      for (const c of [info.cotas.horizontal, info.cotas.vertical]) {
        assert.equal(solapa(c.cajaTexto, q.caja), false, `${e.id}: texto cota pisa ${q.id}`);
      }
    }
    for (const s of sillas) {
      assert.equal(solapa(info.etiqueta.caja, s.caja), false, `${e.id}: rótulo pisa ${s.id}`);
    }
  }

  // Verificar que los símbolos compartidos ordenan losa antes que murete y detallan camas y sofás
  const eqOrd = ordenarEquipamiento(datos.equipamiento);
  assert.ok(eqOrd.findIndex((q) => q.tipo === 'losa') < eqOrd.findIndex((q) => q.tipo === 'murete'));
  const cama = datos.muebles.find((m) => m.tipo === 'cama');
  const sofa = datos.muebles.find((m) => m.tipo === 'sofa');
  assert.ok(trazosMueble(cama).filter((p) => p.estilo === 'muebleDetalle').length >= 1, 'cama debe llevar almohadas');
  assert.ok(trazosMueble(sofa).filter((p) => p.estilo === 'muebleTrazo').length >= 1, 'sofá debe llevar división de cojines');
});

test('calcularEscalaGrafica usa siempre tramos exactos con mitad sin redondeo erróneo', () => {
  for (const ppm of [8, 15, 22, 29.5, 40, 58, 90, 140, 220, 400, 700]) {
    const e = calcularEscalaGrafica(ppm);
    const fin = parseFloat(e.etiquetaFin.replace(' m', '').replace(',', '.'));
    const mitad = parseFloat(e.etiquetaMitad.replace(',', '.'));
    assert.ok(Math.abs(fin - e.metros) < 1e-9, `ppm=${ppm}: fin=${e.etiquetaFin} vs ${e.metros}`);
    assert.ok(Math.abs(mitad - e.metros / 2) < 1e-9, `ppm=${ppm}: mitad=${e.etiquetaMitad} vs ${e.metros / 2}`);
    assert.equal(e.etiqueta0, '0');
  }
});

test('ajustarPuntoAIman2D imanta a jambas de puerta (0,82 m) y a caras de muro intermedias', () => {
  const imanes = puntosIman2D(piso);
  const caras = carasIman2D(piso);

  // Ambas jambas de la puerta del dormitorio 3 deben medir 0,82 m exactos
  const j1 = ajustarPuntoAIman2D(4.53, 5.15, imanes, caras, { radioEsquina: 0.45, radioCara: 0.25 });
  const j2 = ajustarPuntoAIman2D(5.34, 5.15, imanes, caras, { radioEsquina: 0.45, radioCara: 0.25 });
  assert.equal(j1.iman, true);
  assert.equal(j2.iman, true);
  const resPuerta = piso.medir(j1.p, j2.p);
  assert.ok(Math.abs(resPuerta.metros - 0.82) < 0.01, `puerta dormitorio 3 dio ${resPuerta.metros}`);

  // Punto cerca del centro de un muro largo (sin esquinas cerca) debe imantarse a la cara x=0
  const cara = ajustarPuntoAIman2D(0.06, 2.5, imanes, caras, { radioEsquina: 0.35, radioCara: 0.25 });
  assert.equal(cara.iman, true);
  assert.equal(cara.tipo, 'cara');
  assert.ok(Math.abs(cara.p[0] - 0) < 1e-6, `esperado x=0, obtenido ${cara.p[0]}`);
});

test('la segunda esquina se busca a escuadra con la primera, sin medir la diagonal del muro', () => {
  const imanes = puntosIman2D(piso), caras = carasIman2D(piso), radios = { radioEsquina: 0.55, radioCara: 0.35 };
  for (const h of datos.huecos) {
    const [x0, y0, x1, y1] = h.caja, enX = x1 - x0 > y1 - y0;
    const a = [x0, y0, 0], cerca = enX ? [x1, y1 - 0.02] : [x1 - 0.02, y1]; // el dedo cae junto a la esquina opuesta
    const b = ajustarPuntoAIman2D(...cerca, imanes, caras, { ...radios, desde: a }).p;
    assert.ok(Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - (enX ? x1 - x0 : y1 - y0)) < 0.006, h.id + ' ' + b);
  }
  // Una diagonal de verdad, de esquina a esquina de una habitación, no se toca
  const d = ajustarPuntoAIman2D(5.34, 5.11, imanes, caras, { ...radios, desde: [2.946, 0, 0] }).p;
  assert.ok(d[0] - 2.946 > 2 && d[1] > 5);
});

test('entre la jamba y el pilar pegado a ella, casi a la misma distancia, gana la jamba; con zoom se puede elegir el pilar', () => {
  const imanes = puntosIman2D(piso), caras = carasIman2D(piso);
  assert.ok(Math.abs(ajustarPuntoAIman2D(4.5, 5.11, imanes, caras, { radioEsquina: 0.55, radioCara: 0.35 }).p[0] - 4.526) < 0.006);
  assert.ok(Math.abs(ajustarPuntoAIman2D(4.49, 5.11, imanes, caras, { radioEsquina: 0.1, radioCara: 0.07 }).p[0] - 4.487) < 0.006);
});

for (const { entrada, datos, piso } of proyectos) test(entrada.id + ': las cotas acaban en el perímetro real de cada estancia', () => {
  const anotaciones = disponerAnotaciones(piso);
  for (const e of datos.espacios.filter(e => !e.parteDe)) {
    const { etiqueta, cotas } = anotaciones.get(e.id);
    assert.ok(dentroPoligono(e.poligono, etiqueta.x, etiqueta.y), e.id);
    for (const c of [cotas.horizontal, cotas.vertical]) {
      for (const p of [c.p0, c.p1]) assert.ok(alBorde(e.poligono, ...p).d < 0.001, e.id);
      assert.ok(Math.abs(Math.hypot(c.p1[0] - c.p0[0], c.p1[1] - c.p0[1]) - c.metros) < 1e-6);
    }
    const pared = datos.muros.find(m => m.giro && datos.huecos.some(h => h.muro === m.id && h.une.includes(e.id)));
    if (pared) {
      const g = pared.giro * Math.PI / 180;
      for (const [c, a] of [[cotas.horizontal, g], [cotas.vertical, g + Math.PI / 2]]) {
        const d = (c.p1[0] - c.p0[0]) * Math.sin(a) - (c.p1[1] - c.p0[1]) * Math.cos(a);
        assert.ok(Math.abs(d) < 0.001, e.id);
      }
    }
  }
});
