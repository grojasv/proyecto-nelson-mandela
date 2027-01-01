import { cadenas, remates } from '../plano/cadenas.js';
import { num } from '../nucleo/piso.js';
import {
  solidosEnCorte,
  geometriaHueco,
  disponerAnotaciones,
  lineasNombreEspacio,
  cotasExteriores,
  areaSolapeCajas,
} from '../plano/geometria.js';
import {
  carpinteria, ordenarEquipamiento,
  ordenarMuebles,
  trazosEquipamiento,
  trazosMueble,
} from '../plano/simbolos.js';
import { EN_EJES, trazosReforma } from '../plano/reforma.js';

// Estilos gráficos PDF para las primitivas compartidas de src/plano/simbolos.js
const ESTILO_PDF = {
  lineaFina:        { relleno: '#d9d5cd', trazo: null },
  losa:             { relleno: '#efede7', trazo: '#b8b2a8', grosor: 0.16 },
  murete:           { relleno: '#9e9890', trazo: '#3a3632', grosor: 0.18 },
  barandilla:       { relleno: '#e8e5de', trazo: '#524d47', grosor: 0.16 },
  barandillaVidrio: { trazo: '#6e838f', grosor: 0.18 },
  encimera:         { relleno: '#faf9f6', trazo: '#524d47', grosor: 0.24 },
  moduloBajo:       { trazo: '#c5bfb6', grosor: 0.12 },
  muebleAlto:       { trazo: '#9a948b', grosor: 0.14, discontinua: [1.2, 0.9] },
  equipoLleno:      { relleno: '#ebe8e1', trazo: '#524d47', grosor: 0.18 },
  equipoContorno:   { relleno: '#ffffff', trazo: '#3a3632', grosor: 0.18 },
  equipoTrazo:      { trazo: '#66615b', grosor: 0.15 },
  equipoPunto:      { relleno: '#524d47', trazo: null },
  huecoAparato:     { trazo: '#8c867e', grosor: 0.14, discontinua: [1.0, 0.8] },
  sanitario:        { relleno: '#ffffff', trazo: '#47433e', grosor: 0.18 },
  duchaPendiente:   { trazo: '#b8b2a8', grosor: 0.12 },
  armario:          { relleno: '#f4f2ec', trazo: '#66615b', grosor: 0.18 },
  armarioBarra:     { trazo: '#7a746c', grosor: 0.15, discontinua: [1.2, 0.8] },
  alfombra:         { relleno: '#f3f0e8', trazo: '#c5bfb6', grosor: 0.14 },
  alfombraBorde:    { trazo: '#d8d3c9', grosor: 0.12, discontinua: [0.9, 0.7] },
  muebleRelleno:    { relleno: '#f7f5f0', trazo: '#827c74', grosor: 0.16 },
  muebleDetalle:    { relleno: '#edeae3', trazo: '#827c74', grosor: 0.14 },
  muebleCabecero:   { relleno: '#827c74', trazo: '#66615b', grosor: 0.12 },
  muebleTrazo:      { trazo: '#827c74', grosor: 0.14 },
  muebleTrazoSuave: { trazo: '#aba59c', grosor: 0.12 },
  planta:           { relleno: '#edf2eb', trazo: '#6b7d67', grosor: 0.16 },
  plantaHoja:       { trazo: '#6b7d67', grosor: 0.14 },
  reformaQuita:     { trazo: '#9c4a2b', grosor: 0.18, discontinua: [1.4, 0.9] },
  reformaMuro:      { relleno: '#9c4a2b', trazo: null },
  reformaPone:      { trazo: '#9c4a2b', grosor: 0.3 },
};

function dibujarTrazosPdf(hoja, trazos, mx, my, mm, { giro, caja: [x, y, u, v] }) {
  if (giro) {
    hoja.guardar();
    hoja.girar(mx((x + u) / 2), my((y + v) / 2), giro);
  }
  for (const p of trazos) {
    const st = ESTILO_PDF[p.estilo] ?? ESTILO_PDF.equipoTrazo;
    hoja.discontinua(st.discontinua ?? []);
    if (st.trazo) {
      hoja.colorTrazo(st.trazo);
      hoja.grosor(st.grosor ?? 0.16);
    }
    if (st.relleno) hoja.colorRelleno(st.relleno);
    const modo = st.relleno && st.trazo ? 'B' : st.relleno ? 'f' : 'S';

    if (p.tipo === 'rect') {
      hoja.rect(mx(p.x), my(p.y), mm(p.w), mm(p.h), modo, p.rx ? mm(p.rx) : 0);
    } else if (p.tipo === 'linea') {
      hoja.linea(mx(p.x1), my(p.y1), mx(p.x2), my(p.y2));
    } else if (p.tipo === 'circulo') {
      hoja.circulo(mx(p.cx), my(p.cy), mm(p.r), modo);
    } else if (p.tipo === 'elipse') {
      hoja.elipse(mx(p.cx), my(p.cy), mm(p.rx), mm(p.ry), modo);
    }
  }
  if (giro) hoja.restaurar();
}

/** Dibuja el plano arquitectónico en `hoja` a escala exacta: `escala` mm por metro. `papel`: metros que ocupa un texto respecto a 1:50. */
export function dibujarPlantaEnPdf(hoja, piso, { origX, origY, escala, papel, anchoTextoMm, muebles, medidas, zona }) {
  const ocupadas = []; // cajas en mm de cotas y rótulos: las etiquetas de las medidas no las pisan
  const ocupar = (x, y, w, h) => ocupadas.push([x - w / 2, y - h / 2, x + w / 2, y + h / 2]);
  const mx = (x) => origX + x * escala;
  const my = (y) => origY + y * escala;
  const mm = (v) => v * escala;
  const anotaciones = disponerAnotaciones(piso, { incluirMuebles: muebles, papel });

  // 1. Suelos de estancias
  for (const e of piso.datos.espacios) {
    hoja.colorRelleno(e.exterior ? '#f2f0ea' : e.suelo === 'gres' ? '#f7f6f2' : '#ffffff');
    hoja.poligono(e.poligono.map(([x, y]) => [mx(x), my(y)]), 'f');
  }

  // 2. Equipamiento fijo (símbolos compartidos; losa antes que murete y barandilla)
  hoja.guardar();
  for (const q of ordenarEquipamiento(piso.datos.equipamiento)) {
    dibujarTrazosPdf(hoja, trazosEquipamiento(q, { omitirSecundarios: true }), mx, my, mm, q);
  }
  hoja.restaurar();

  // 3. Mobiliario opcional (mismos símbolos detallados que en pantalla)
  if (muebles) {
    hoja.guardar();
    for (const m of ordenarMuebles(piso.datos.muebles)) {
      dibujarTrazosPdf(hoja, trazosMueble(m), mx, my, mm, m);
    }
    hoja.restaurar();
  }

  // 4. Falsos techos (discontinua)
  hoja.guardar();
  hoja.colorTrazo('#8c867e');
  hoja.grosor(0.22);
  hoja.discontinua([2.2, 1.4]);
  for (const ft of piso.falsosTechos) {
    if (piso.espacio.get(ft.espacio)?.parteDe) continue;
    hoja.poligono(ft.poligono.map(([x, y]) => [mx(x), my(y)]), 'S');
  }
  hoja.restaurar();

  // 5. Muros cortados y pilares (rellenos exactos a escala)
  hoja.guardar();
  for (const s of solidosEnCorte(piso)) {
    const [x0, y0, x1, y1] = s.caja ?? [];
    const fill = s.tipo === 'pilar' ? '#141210' : s.tipo === 'tabique' ? '#57524b' : '#2a2724';
    hoja.colorRelleno(fill);
    hoja.colorTrazo('#1f1d1b');
    hoja.grosor(0.14);
    if (s.caja) hoja.rect(mx(x0), my(y0), mm(x1 - x0), mm(y1 - y0), 'B');
    else hoja.poligono(s.poligono.map(([x, y]) => [mx(x), my(y)]), 'B');
  }
  hoja.restaurar();

  // 6. Huecos: carpintería, vidrios y arcos de apertura de puertas
  hoja.guardar();
  for (const h of piso.datos.huecos) {
    const geo = geometriaHueco(piso, h);
    const [x0, y0, x1, y1] = h.caja;
    const detalle = carpinteria(piso, geo);
    if (detalle) dibujarTrazosPdf(hoja, detalle, mx, my, mm, h);
    else if (h.tipo === 'paso') {
      hoja.colorTrazo('#9c958c');
      hoja.grosor(0.16);
      hoja.discontinua([1.5, 1.1]);
      if (geo.horizontal) {
        hoja.linea(mx(x0), my(y0), mx(x1), my(y0));
        hoja.linea(mx(x0), my(y1), mx(x1), my(y1));
      } else {
        hoja.linea(mx(x0), my(y0), mx(x0), my(y1));
        hoja.linea(mx(x1), my(y0), mx(x1), my(y1));
      }
      continue;
    }

    hoja.discontinua([]);
    if (!detalle && (h.tipo === 'ventana' || h.tipo === 'balconera')) {
      hoja.colorRelleno('#ffffff');
      hoja.colorTrazo('#524d47');
      hoja.grosor(0.16);
      hoja.rect(mx(x0), my(y0), mm(x1 - x0), mm(y1 - y0), 'B');
      const sep = Math.min(0.024, geo.grosor * 0.14);
      hoja.colorTrazo('#1f1d1b');
      hoja.grosor(0.16);
      if (geo.horizontal) {
        hoja.linea(mx(x0), my(geo.cy - sep), mx(x1), my(geo.cy - sep));
        hoja.linea(mx(x0), my(geo.cy + sep), mx(x1), my(geo.cy + sep));
      } else {
        hoja.linea(mx(geo.cx - sep), my(y0), mx(geo.cx - sep), my(y1));
        hoja.linea(mx(geo.cx + sep), my(y0), mx(geo.cx + sep), my(y1));
      }
    }

    for (const hj of geo.hojas) {
      if (hj.tipo !== 'abatible' || !hj.dibujarArco) continue;
      hoja.colorTrazo('#7a746c');
      hoja.grosor(0.16);
      hoja.discontinua([1.3, 1.0]);
      hoja.arco(mx(hj.bisagra[0]), my(hj.bisagra[1]), mm(hj.len), hj.angCerrado, hj.angAbierto);
      hoja.discontinua([]);
      hoja.colorTrazo('#2a2724');
      hoja.grosor(0.32);
      hoja.linea(mx(hj.bisagra[0]), my(hj.bisagra[1]), mx(hj.abierto[0]), my(hj.abierto[1]));
    }
  }
  hoja.restaurar();

  const reforma = trazosReforma(piso, { muebles });
  if (reforma.length) {
    hoja.guardar();
    dibujarTrazosPdf(hoja, reforma, mx, my, mm, EN_EJES);
    hoja.restaurar();
  }

  // 7. Cotas interiores por estancia (evitando obstáculos, arcos y rótulos)
  hoja.guardar();
  const tk = 1.0;
  const filas = cadenas(piso, true, papel);
  for (const e of piso.datos.espacios) {
    if (e.parteDe) continue;
    const info = anotaciones.get(e.id);
    if (!info) continue;
    for (const c of info.cotas.dibujadas) {
      // A 1:75 en un distribuidor no caben rótulo y cota: se lee antes el nombre.
      if (areaSolapeCajas(c.cajaTexto, info.etiqueta.caja) > 0.02) continue;
      if (c.angulo != null) { filas.push(c); continue; }
      const x0 = mx(c.p0[0]), y0 = my(c.p0[1]);
      const x1 = mx(c.p1[0]), y1 = my(c.p1[1]);
      const tx = mx(c.textoPos[0]), ty = my(c.textoPos[1]);
      hoja.colorTrazo('#948d84');
      hoja.grosor(0.14);
      hoja.linea(x0, y0, x1, y1);
      hoja.colorTrazo('#66615b');
      hoja.grosor(0.22);
      hoja.linea(x0 - tk, y0 + tk, x0 + tk, y0 - tk);
      hoja.linea(x1 - tk, y1 + tk, x1 + tk, y1 - tk);
      const txt = num(c.metros, 2);
      const tw = anchoTextoMm(txt, 'mono', 6.4) + 1.4;
      ocupar(tx, ty, ...(c.eje === 'x' ? [tw, 2.7] : [2.7, tw]));
      if (c.eje === 'x') {
        hoja.colorRelleno('#ffffff');
        hoja.rect(tx - tw / 2, ty - 1.35, tw, 2.7, 'f', 0.4);
        hoja.texto(txt, tx, ty + 0.85, { fuente: 'mono', tam: 6.4, color: '#4f4a44', alinear: 'centro' });
      } else {
        hoja.colorRelleno('#ffffff');
        hoja.rect(tx - 1.35, ty - tw / 2, 2.7, tw, 'f', 0.4);
        hoja.texto(txt, tx + 0.85, ty, { fuente: 'mono', tam: 6.4, color: '#4f4a44', alinear: 'centro', rot90: true });
      }
    }
  }
  hoja.restaurar();

  // 8. Cotas exteriores (ancho total, cadena de huecos norte y fondos)
  hoja.guardar();
  for (const c of filas) {
    hoja.colorTrazo('#66615b');
    hoja.grosor(0.16);
    for (const [p, q] of [[c.p0, c.p1], ...remates(c, papel)]) hoja.linea(mx(p[0]), my(p[1]), mx(q[0]), my(q[1]));
    const x = mx(c.textoPos[0]), y = my(c.textoPos[1]);
    const largoTxt = anchoTextoMm(num(c.metros, 2), 'mono', 6.8) + 1.4, ca = Math.abs(Math.cos(c.angulo * Math.PI / 180)), sa = Math.abs(Math.sin(c.angulo * Math.PI / 180));
    ocupar(x, y, largoTxt * ca + 2.7 * sa, largoTxt * sa + 2.7 * ca);
    hoja.guardar();
    hoja.girar(x, y, c.angulo);
    if (c.cajaTexto) { // dentro de la vivienda puede tener debajo un toldo o una trama
      const tw = anchoTextoMm(num(c.metros, 2), 'mono', 6.8) + 1.4;
      hoja.colorRelleno('#ffffff');
      hoja.rect(x - tw / 2, y - 1.35, tw, 2.7, 'f', 0.4);
    }
    hoja.texto(num(c.metros, 2), x, y + 0.85, { fuente: 'mono', tam: 6.8, color: '#1f1d1b', alinear: 'centro' });
    hoja.restaurar();
  }
  if (!filas.length) {
    const ext = cotasExteriores(piso);
    const [emx0, emy0, emx1, emy1] = ext.envolventeMuros;
    const [, allMinY, , allMaxY] = ext.envolventeTotal;

    const dibujarCotaExtH = (a, b, yRef, yLinea) => {
      const xa = mx(a), xb = mx(b), yl = my(yLinea), yr = my(yRef);
      hoja.colorTrazo('#8c867e');
      hoja.grosor(0.14);
      hoja.linea(xa, yr - 1.2, xa, yl - 1.4);
      hoja.linea(xb, yr - 1.2, xb, yl - 1.4);
      hoja.linea(xa, yl, xb, yl);
      hoja.colorTrazo('#3a3632');
      hoja.grosor(0.24);
      hoja.linea(xa - tk, yl + tk, xa + tk, yl - tk);
      hoja.linea(xb - tk, yl + tk, xb + tk, yl - tk);
      ocupar((xa + xb) / 2, yl - 2, anchoTextoMm(num(b - a, 2), 'mono', 6.8) + 1, 2.7);
      hoja.texto(num(b - a, 2), (xa + xb) / 2, yl - 1.2, { fuente: 'mono', tam: 6.8, color: '#1f1d1b', alinear: 'centro' });
    };

    const dibujarCotaExtV = (a, b, xRef, xLinea) => {
      const ya = my(a), yb = my(b), xl = mx(xLinea), xr = mx(xRef);
      hoja.colorTrazo('#8c867e');
      hoja.grosor(0.14);
      hoja.linea(xr - 1.2, ya, xl - 1.4, ya);
      hoja.linea(xr - 1.2, yb, xl - 1.4, yb);
      hoja.linea(xl, ya, xl, yb);
      hoja.colorTrazo('#3a3632');
      hoja.grosor(0.24);
      hoja.linea(xl - tk, ya + tk, xl + tk, ya - tk);
      hoja.linea(xl - tk, yb + tk, xl + tk, yb - tk);
      ocupar(xl - 2.1, (ya + yb) / 2, 2.7, anchoTextoMm(num(b - a, 2), 'mono', 6.8) + 1);
      hoja.texto(num(b - a, 2), xl - 1.3, (ya + yb) / 2, { fuente: 'mono', tam: 6.8, color: '#1f1d1b', alinear: 'centro', rot90: true });
    };

    const yCadena = allMinY - 0.55;
    const yTotalNorte = allMinY - 1.05;
    for (const [a, b] of ext.cadenaNorte) {
      if (b - a >= 0.25) dibujarCotaExtH(a, b, emy0, yCadena);
    }
    dibujarCotaExtH(emx0, emx1, emy0, yTotalNorte);
    dibujarCotaExtV(emy0, emy1, emx0, emx0 - 0.55);
    if (allMinY < emy0 - 0.1) {
      dibujarCotaExtV(allMinY, allMaxY, emx0, emx0 - 1.05);
    }
  }
  hoja.restaurar();

  // 9. Rótulos de estancias (colocación automática + fondo limpio)
  for (const e of piso.datos.espacios) {
    const area = piso.superficie(e.id);
    if (e.parteDe || area < 1.0) continue;
    const info = anotaciones.get(e.id);
    if (!info) continue;
    const pt = info.etiqueta;
    const compacto = pt.compacto;
    const lineas = lineasNombreEspacio(e.nombre, info.cotas.ancho);
    const tamNom = compacto ? 6.4 : 7.4;
    const tamNum = compacto ? 5.8 : 6.5;
    const px = mx(pt.x), py = my(pt.y);

    const areaTxt = `${num(area, 2)} m²`;
    const tieneAltura = e.techo.z !== null && e.techo.z < piso.datos.alturas.libre.valor - 0.01;
    const altTxt = tieneAltura ? `h ${num(e.techo.z, 2)} m` : '';
    const wCaja = Math.max(
      ...lineas.map((l) => anchoTextoMm(l, 'negrita', tamNom)),
      anchoTextoMm(areaTxt, 'mono', tamNum),
      altTxt ? anchoTextoMm(altTxt, 'mono', 5.2) : 0,
    ) + 2.4;
    const interNom = compacto ? 2.4 : 2.8;
    const hCaja = lineas.length * interNom + 2.6 + (tieneAltura ? 2.1 : 0) + 1.4;
    hoja.colorRelleno('#ffffff');
    hoja.rect(px - wCaja / 2, py - hCaja / 2, wCaja, hCaja, 'f', 0.6);
    ocupar(px, py, wCaja, hCaja);

    let yCur = py - hCaja / 2 + 2.5;
    for (const lin of lineas) {
      hoja.texto(lin, px, yCur, { fuente: 'negrita', tam: tamNom, color: '#1f1d1b', alinear: 'centro' });
      yCur += interNom;
    }
    hoja.texto(areaTxt, px, yCur, { fuente: 'mono', tam: tamNum, color: '#66615b', alinear: 'centro' });
    if (tieneAltura) {
      hoja.texto(altTxt, px, yCur + 2.1, { fuente: 'mono', tam: 5.2, color: '#66615b', alinear: 'centro' });
    }
  }

  // 10. Medidas de la propuesta sobre el plano: primero las líneas y encima las etiquetas, donde no pisen nada
  const hexFuente = { foto: '#2f6b4f', plano: '#2c5b86', tabla: '#2c5b86', supuesto: '#a5620c' };
  const lineasMed = (medidas ?? []).flatMap((med, idx) => {
    if (!med?.a || !med?.b) return [];
    const res = piso.medir(med.a, med.b);
    return [{ n: idx + 1, metros: res.metros, col: hexFuente[res.fuente] ?? '#9c4a2b', a: [mx(med.a[0]), my(med.a[1])], b: [mx(med.b[0]), my(med.b[1])] }];
  });
  for (const { col, a, b } of lineasMed) {
    hoja.guardar();
    hoja.colorTrazo(col);
    hoja.colorRelleno(col);
    hoja.grosor(0.35);
    hoja.linea(...a, ...b);
    hoja.circulo(...a, 0.85, 'f');
    hoja.circulo(...b, 0.85, 'f');
    hoja.restaurar();
  }
  for (const med of lineasMed) {
    const etiq = `#${med.n} ${num(med.metros, 2)} m`;
    const { caja: [x0, y0, x1, y1], guia } = sitioEtiqueta(med, anchoTextoMm(etiq, 'mono', 6.4) + 2.4, 3.6, ocupadas, lineasMed, zona);
    ocupadas.push([x0, y0, x1, y1]);
    hoja.guardar();
    hoja.colorTrazo(med.col);
    if (guia) { hoja.grosor(0.14); hoja.linea(...guia); }
    hoja.colorRelleno('#ffffff');
    hoja.grosor(0.22);
    hoja.rect(x0, y0, x1 - x0, y1 - y0, 'B', 0.5);
    hoja.texto(etiq, (x0 + x1) / 2, y0 + 2.6, { fuente: 'mono', tam: 6.4, color: med.col, alinear: 'centro' });
    hoja.restaurar();
  }
}

/**
 * Dónde va la etiqueta de una medida: en su línea si está libre; si no, corrida a lo largo o a un lado, lo más cerca posible.
 * Nunca pisa cotas, rótulos ni otras etiquetas mientras quede sitio en la zona. `guia` la une a su línea si queda separada.
 */
export function sitioEtiqueta({ a, b }, ancho, alto, ocupadas, lineas = [], zona = [-Infinity, -Infinity, Infinity, Infinity]) {
  const dx = b[0] - a[0], dy = b[1] - a[1], largo = Math.hypot(dx, dy), n = largo > 1e-6 ? [-dy / largo, dx / largo] : [0, 1];
  const medio = (Math.abs(n[0]) * ancho + Math.abs(n[1]) * alto) / 2, aire = 0.6;
  const puntos = lineas.flatMap((l) => [l.a, l.b]);
  let mejor = null;
  for (let i = 0; i <= 16; i++) {
    const k = 0.5 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.05, px = a[0] + dx * k, py = a[1] + dy * k;
    for (let j = 0; j <= 48; j++) {
      const hueco = j ? 0.8 + Math.floor((j - 1) / 2) * 1.5 : 0, lado = j % 2 ? 1 : -1, d = j ? lado * (medio + hueco) : 0;
      const cx = px + n[0] * d, cy = py + n[1] * d - (j ? 0 : 0.5); // sobre la línea, un pelo por encima
      const caja = [cx - ancho / 2, cy - alto / 2, cx + ancho / 2, cy + alto / 2];
      let coste = Math.abs(k - 0.5) * largo * 0.4 + (j ? 3 + hueco : 0);
      if (mejor && coste >= mejor.coste) continue;
      if (caja[0] < zona[0] || caja[1] < zona[1] || caja[2] > zona[2] || caja[3] > zona[3]) coste += 1e6;
      const con = [caja[0] - aire, caja[1] - aire, caja[2] + aire, caja[3] + aire];
      for (const o of ocupadas) { const s = areaSolapeCajas(con, o); if (s > 0) coste += 1e3 + s; }
      for (const [x, y] of puntos) if (x > con[0] && x < con[2] && y > con[1] && y < con[3]) coste += 6; // tapa el extremo de una medida
      for (const l of lineas) if ((l.a !== a || l.b !== b) && cruzaCaja(l.a, l.b, caja)) coste += 4;
      if (mejor && coste >= mejor.coste) continue;
      const qx = Math.min(Math.max(px, caja[0]), caja[2]), qy = Math.min(Math.max(py, caja[1]), caja[3]);
      mejor = { coste, caja, guia: hueco > 1 ? [px, py, qx, qy] : null };
    }
  }
  return mejor;
}

/** ¿Pasa el segmento por dentro de la caja? */
function cruzaCaja([x0, y0], [x1, y1], c) {
  let t0 = 0, t1 = 1;
  for (const [p, d, lo, hi] of [[x0, x1 - x0, c[0], c[2]], [y0, y1 - y0, c[1], c[3]]]) {
    if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) return false; continue; }
    const u = (lo - p) / d, v = (hi - p) / d;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 < t1;
}
