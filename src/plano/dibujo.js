// Dibujo arquitectónico SVG puro a partir de crearPiso(datos).
// Usa 100 unidades SVG = 1 metro (cm) para evitar cuantización tipográfica subpíxel en navegadores.
import { cadenas, remates } from './cadenas.js';
import { num } from '../nucleo/piso.js';
import {
  cajaPiso,
  solidosEnCorte,
  geometriaHueco,
  disponerAnotaciones,
  lineasNombreEspacio,
} from './geometria.js';
import {
  carpinteria, ordenarEquipamiento,
  ordenarMuebles,
  trazosEquipamiento,
  trazosMueble,
} from './simbolos.js';
import { EN_EJES, trazosReforma } from './reforma.js';

export const NS_SVG = 'http://www.w3.org/2000/svg';
export const ESCALA_SVG = 100;

export function elSvg(tag, attrs = {}, texto = null) {
  const el = document.createElementNS(NS_SVG, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) el.setAttribute(k, String(v));
  }
  if (texto !== null) el.textContent = texto;
  return el;
}

/** Convierte metros a unidades SVG (cm) con precisión de 0,01 mm. */
export const u = (m) => Number((m * ESCALA_SVG).toFixed(2));
const f = (n) => Number(n.toFixed(2));

/** Convierte polígono en metros [[x,y], ...] a cadena SVG points. */
export const puntosSvg = (pol) => pol.map(([x, y]) => `${u(x)},${u(y)}`).join(' ');

const CLASE_ESTILO = {
  lineaFina: 'pl-linea-fina',
  losa: 'pl-losa',
  murete: 'pl-murete',
  barandilla: 'pl-barandilla',
  barandillaVidrio: 'pl-barandilla-vidrio',
  encimera: 'pl-encimera',
  moduloBajo: 'pl-modulo-bajo',
  muebleAlto: 'pl-mueble-alto',
  equipoLleno: 'pl-equipo-lleno',
  equipoContorno: 'pl-equipo-contorno',
  equipoTrazo: 'pl-equipo-trazo',
  equipoPunto: 'pl-equipo-punto',
  huecoAparato: 'pl-hueco-aparato',
  sanitario: 'pl-sanitario',
  duchaPendiente: 'pl-ducha-pendiente',
  armario: 'pl-armario',
  armarioBarra: 'pl-armario-barra',
  alfombra: 'pl-alfombra',
  alfombraBorde: 'pl-alfombra-borde',
  muebleRelleno: 'pl-mueble-relleno',
  muebleDetalle: 'pl-mueble-detalle',
  muebleCabecero: 'pl-mueble-cabecero',
  muebleTrazo: 'pl-mueble-trazo',
  muebleTrazoSuave: 'pl-mueble-trazo-suave',
  planta: 'pl-planta',
  plantaHoja: 'pl-planta-hoja',
  reformaQuita: 'pl-reforma-quita',
  reformaMuro: 'pl-reforma-muro',
  reformaPone: 'pl-reforma-pone',
};

function emitirTrazosSvg(g, trazos, { giro, caja: [x, y, u1, v] }) {
  if (giro) {
    const local = elSvg('g', { transform: `rotate(${giro} ${u((x + u1) / 2)} ${u((y + v) / 2)})` });
    g.append(local);
    g = local;
  }
  for (const t of trazos) {
    const cls = CLASE_ESTILO[t.estilo] ?? 'pl-equipo-trazo';
    if (t.tipo === 'rect') {
      g.append(elSvg('rect', {
        x: u(t.x), y: u(t.y), width: u(t.w), height: u(t.h),
        rx: t.rx ? u(t.rx) : null,
        class: cls,
      }));
    } else if (t.tipo === 'linea') {
      g.append(elSvg('line', {
        x1: u(t.x1), y1: u(t.y1), x2: u(t.x2), y2: u(t.y2),
        class: cls,
      }));
    } else if (t.tipo === 'circulo') {
      g.append(elSvg('circle', { cx: u(t.cx), cy: u(t.cy), r: u(t.r), class: cls }));
    } else if (t.tipo === 'elipse') {
      g.append(elSvg('ellipse', { cx: u(t.cx), cy: u(t.cy), rx: u(t.rx), ry: u(t.ry), class: cls }));
    }
  }
}

/** Dibuja un elemento de equipamiento fijo usando la descripción compartida de símbolos. */
export function dibujarEquipamientoSvg(q, { simplificado = false } = {}) {
  const g = elSvg('g', { class: `pl-eq pl-eq--${q.tipo}`, 'data-id': q.id });
  emitirTrazosSvg(g, trazosEquipamiento(q, { simplificado }), q);
  return g;
}

/** Dibuja un mueble usando la descripción compartida de símbolos. */
export function dibujarMuebleSvg(m) {
  const g = elSvg('g', { class: `pl-mueble pl-mueble--${m.tipo}`, 'data-id': m.id });
  emitirTrazosSvg(g, trazosMueble(m), m);
  return g;
}

/** Dibuja un hueco (carpintería, vidrio, hoja y arco de apertura) en SVG. */
export function dibujarHuecoSvg(piso, h, { simplificado = false } = {}) {
  const geo = geometriaHueco(piso, h);
  const [x0, y0, x1, y1] = h.caja;
  const g = elSvg('g', { class: `pl-hueco pl-hueco--${h.tipo}`, 'data-id': h.id });

  const detalle = carpinteria(piso, geo);
  if (detalle) emitirTrazosSvg(g, detalle, h);
  else if (h.tipo === 'paso') {
    if (geo.horizontal) {
      g.append(elSvg('line', { x1: u(x0), y1: u(y0), x2: u(x1), y2: u(y0), class: 'pl-paso' }));
      g.append(elSvg('line', { x1: u(x0), y1: u(y1), x2: u(x1), y2: u(y1), class: 'pl-paso' }));
    } else {
      g.append(elSvg('line', { x1: u(x0), y1: u(y0), x2: u(x0), y2: u(y1), class: 'pl-paso' }));
      g.append(elSvg('line', { x1: u(x1), y1: u(y0), x2: u(x1), y2: u(y1), class: 'pl-paso' }));
    }
    return g;
  }

  else if (h.tipo === 'ventana' || h.tipo === 'balconera') {
    g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(x1 - x0), height: u(y1 - y0), class: 'pl-ventana-caja' }));
    const sep = Math.min(0.024, geo.grosor * 0.14);
    if (geo.horizontal) {
      g.append(elSvg('line', { x1: u(x0), y1: u(geo.cy - sep), x2: u(x1), y2: u(geo.cy - sep), class: 'pl-carpinteria' }));
      g.append(elSvg('line', { x1: u(x0), y1: u(geo.cy + sep), x2: u(x1), y2: u(geo.cy + sep), class: 'pl-carpinteria' }));
    } else {
      g.append(elSvg('line', { x1: u(geo.cx - sep), y1: u(y0), x2: u(geo.cx - sep), y2: u(y1), class: 'pl-carpinteria' }));
      g.append(elSvg('line', { x1: u(geo.cx + sep), y1: u(y0), x2: u(geo.cx + sep), y2: u(y1), class: 'pl-carpinteria' }));
    }
    const marco = Math.min(0.055, h.marco ?? 0.05);
    const puntosMarco = new Set([geo.horizontal ? x0 : y0, geo.horizontal ? x1 : y1]);
    for (const hj of geo.hojas) { puntosMarco.add(hj.a); puntosMarco.add(hj.b); }
    for (const p of puntosMarco) {
      if (geo.horizontal) {
        g.append(elSvg('line', { x1: u(p), y1: u(y0), x2: u(p), y2: u(y1), class: 'pl-carpinteria-marco' }));
      } else {
        g.append(elSvg('line', { x1: u(x0), y1: u(p), x2: u(x1), y2: u(p), class: 'pl-carpinteria-marco' }));
      }
    }
    if (h.celosia && !simplificado && !geo.horizontal) {
      const n = 7;
      for (let i = 1; i < n; i++) {
        const py = y0 + ((y1 - y0) * i) / n;
        g.append(elSvg('line', { x1: u(x0), y1: u(py), x2: u(x0 + marco), y2: u(py), class: 'pl-carpinteria' }));
      }
    }
  }

  else if (h.tipo === 'puerta') {
    const j = 0.035;
    if (geo.horizontal) {
      g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(j), height: u(y1 - y0), class: 'pl-puerta-jamba' }));
      g.append(elSvg('rect', { x: u(x1 - j), y: u(y0), width: u(j), height: u(y1 - y0), class: 'pl-puerta-jamba' }));
    } else {
      g.append(elSvg('rect', { x: u(x0), y: u(y0), width: u(x1 - x0), height: u(j), class: 'pl-puerta-jamba' }));
      g.append(elSvg('rect', { x: u(x0), y: u(y1 - j), width: u(x1 - x0), height: u(j), class: 'pl-puerta-jamba' }));
    }
  }

  for (const hj of geo.hojas) {
    if (hj.tipo !== 'abatible' || !hj.dibujarArco) continue;
    const [bx, by] = hj.bisagra;
    const [ax, ay] = hj.abierto;
    const [cx, cy] = hj.cerrado;
    const dArco = `M ${u(cx)} ${u(cy)} A ${u(hj.len)} ${u(hj.len)} 0 0 ${hj.sweepSvg} ${u(ax)} ${u(ay)}`;
    g.append(elSvg('path', { d: dArco, class: 'pl-puerta-arco' }));
    g.append(elSvg('line', { x1: u(bx), y1: u(by), x2: u(ax), y2: u(ay), class: 'pl-puerta-hoja' }));
  }

  return g;
}

/** Construye las capas base arquitectónicas dentro de un grupo SVG en unidades cm (100 u/m). */
export function construirCapasPlano(piso, {
  miniatura = false,
  conMuebles = false,
  conCotas = !miniatura,
  conEtiquetas = !miniatura,
  conFalsosTechos = !miniatura,
  nombreCorto = null,
} = {}) {
  const raiz = elSvg('g', { class: 'pl-capas' });
  const anotaciones = (conCotas || conEtiquetas)
    ? disponerAnotaciones(piso, { incluirMuebles: true })
    : null;

  // 1. Suelos de estancias
  const capaSuelos = elSvg('g', { class: 'pl-capa-suelos' });
  const [losas, equipamiento] = [true, false].map((v) => ordenarEquipamiento(piso.datos.equipamiento).filter((q) => (q.tipo === 'losa') === v));
  // Las losas van debajo de su estancia, para que al tocarla se vea el color.
  for (const q of losas) capaSuelos.append(dibujarEquipamientoSvg(q, { simplificado: miniatura }));
  for (const e of piso.datos.espacios) {
    const cls = ['pl-espacio', e.exterior ? 'pl-espacio--exterior' : '', e.suelo === 'gres' ? 'pl-espacio--humedo' : ''].filter(Boolean).join(' ');
    capaSuelos.append(elSvg('polygon', {
      points: puntosSvg(e.poligono),
      class: cls,
      'data-espacio': e.id,
    }));
  }
  raiz.append(capaSuelos);

  // 2. Equipamiento fijo
  const capaEq = elSvg('g', { class: 'pl-capa-equipamiento' });
  for (const q of equipamiento) {
    if (miniatura && (q.tipo === 'muebleBajo' || q.tipo === 'muebleAlto' || q.tipo === 'frente' || q.tipo === 'espejo' || q.tipo === 'grifo' || q.tipo === 'columnaDucha')) continue;
    capaEq.append(dibujarEquipamientoSvg(q, { simplificado: miniatura }));
  }
  raiz.append(capaEq);

  // 3. Mobiliario (conmutable)
  const capaMuebles = elSvg('g', { class: 'pl-capa-muebles', style: conMuebles ? '' : 'display:none' });
  if (!miniatura) {
    for (const m of ordenarMuebles(piso.datos.muebles)) capaMuebles.append(dibujarMuebleSvg(m));
  }
  raiz.append(capaMuebles);

  // 4. Falsos techos (discontinua)
  const capaTechos = elSvg('g', { class: 'pl-capa-falsos-techos' });
  if (conFalsosTechos) {
    for (const ft of piso.falsosTechos) {
      if (piso.espacio.get(ft.espacio)?.parteDe) continue;
      capaTechos.append(elSvg('polygon', {
        points: puntosSvg(ft.poligono),
        class: 'pl-falso-techo',
        'data-espacio': ft.espacio,
      }));
    }
  }
  raiz.append(capaTechos);

  // 5. Muros cortados y pilares
  const capaMuros = elSvg('g', { class: 'pl-capa-muros' });
  for (const s of solidosEnCorte(piso)) {
    const [x0, y0, x1, y1] = s.caja ?? [];
    const forma = s.caja ? { x: u(x0), y: u(y0), width: u(x1 - x0), height: u(y1 - y0) }
      : { points: puntosSvg(s.poligono) };
    capaMuros.append(elSvg(s.caja ? 'rect' : 'polygon', {
      ...forma,
      class: `pl-muro pl-muro--${s.tipo}`,
      'data-muro': s.muro,
      'data-tipo': s.tipo,
    }));
  }
  raiz.append(capaMuros);

  // 6. Huecos: carpintería, vidrios y arcos de apertura
  const capaHuecos = elSvg('g', { class: 'pl-capa-huecos' });
  for (const h of piso.datos.huecos) {
    capaHuecos.append(dibujarHuecoSvg(piso, h, { simplificado: miniatura }));
  }
  raiz.append(capaHuecos);

  // Reforma: lo que se quita, a trazos finos; lo nuevo, con el contorno de color
  const reforma = miniatura ? [] : trazosReforma(piso);
  if (reforma.length) {
    const capa = elSvg('g', { class: 'pl-capa-reforma' });
    emitirTrazosSvg(capa, reforma.filter((t) => !t.mueble), EN_EJES);
    raiz.append(capa);
    emitirTrazosSvg(capaMuebles, reforma.filter((t) => t.mueble), EN_EJES);
  }

  // 7. Cotas interiores por estancia (evitando obstáculos, arcos y rótulos)
  const capaCotas = elSvg('g', { class: 'pl-capa-cotas' });
  if (conCotas && anotaciones) {
    const grupos = [...anotaciones].map(([id, { cotas }]) => [id, cotas.dibujadas]);
    grupos.push([null, cadenas(piso)]);
    for (const [id, cotas] of grupos) {
      const ge = elSvg('g', { class: 'pl-cotas-espacio', 'data-espacio': id });
      for (const c of cotas) {
        const rot = c.angulo ?? (c.eje === 'y' ? -90 : 0);
        const [x0, y0] = c.p0, [x1, y1] = c.p1;
        const [tx, ty] = c.textoPos;
        const gc = elSvg('g', {
          class: 'pl-cota',
          'data-metros': f(c.metros),
          'data-eje': c.eje,
          'data-cadena': id ? null : '',
        });
        gc.append(elSvg('line', { x1: u(x0), y1: u(y0), x2: u(x1), y2: u(y1), class: 'pl-cota-linea' }));
        for (const [[x, y], [a, b]] of remates(c)) {
          gc.append(elSvg('line', { x1: u(x), y1: u(y), x2: u(a), y2: u(b), class: 'pl-cota-remate' }));
        }
        const texto = num(c.metros, 2);
        const wFond = texto.length * 8.4 + 10;
        const hFond = 18;
        const gt = elSvg('g', {
          class: 'pl-cota-texto-g',
          'data-cx': u(tx),
          'data-cy': u(ty),
          'data-rot': rot,
          'data-w': f(wFond),
          'data-h': f(hFond),
          transform: `translate(${u(tx)} ${u(ty)})${rot ? ` rotate(${rot})` : ''}`,
        });
        gt.append(elSvg('rect', {
          x: f(-wFond / 2), y: f(-hFond / 2),
          width: f(wFond), height: f(hFond), rx: 3.5,
          class: 'pl-cota-fondo',
        }));
        gt.append(elSvg('text', {
          x: 0, y: 0,
          class: 'pl-cota-texto',
          'text-anchor': 'middle',
          'dominant-baseline': 'central',
        }, texto));
        gc.append(gt);
        ge.append(gc);
      }
      capaCotas.append(ge);
    }
  }
  raiz.append(capaCotas);

  // 8. Nombres y superficies de estancias (con fondo legible sobre muebles o tramas)
  const capaEtiquetas = elSvg('g', { class: 'pl-capa-etiquetas' });
  if (conEtiquetas && anotaciones) {
    for (const e of piso.datos.espacios) {
      const area = piso.superficie(e.id);
      if (e.parteDe || area < 1.0) continue;
      const info = anotaciones.get(e.id);
      if (!info) continue;
      const pt = info.etiqueta;
      const lineas = lineasNombreEspacio(e.nombre, info.cotas.ancho);
      const corto = nombreCorto ? nombreCorto(e.nombre) : lineas.join(' ');
      const [lx0, ly0, lx1, ly1] = pt.cajaLibre ?? [pt.x - 0.5, pt.y - 0.5, pt.x + 0.5, pt.y + 0.5];
      const compacto = pt.compacto;
      const tamNombre = compacto ? 16.5 : 18.5;
      const tamArea = compacto ? 15 : 16.5;
      const inter = tamNombre * 1.16;
      const areaTxt = `${num(area, 2)} m²`;
      const maxAncho = Math.max(
        ...lineas.map((l) => l.length * tamNombre * 0.56),
        areaTxt.length * tamArea * 0.62,
      );
      const wFondo = maxAncho + 16;
      const totalH = lineas.length * inter + tamArea * 1.12;
      const hFondo = totalH + 10;

      const gE = elSvg('g', {
        class: pt.sobreMueble ? 'pl-etiqueta pl-etiqueta--sobre-mueble' : 'pl-etiqueta',
        'data-espacio': e.id,
        'data-cx': u(pt.x),
        'data-cy': u(pt.y),
        'data-angulo': info.cotas.vertical.angulo,
        'data-libre-x0': u(lx0),
        'data-libre-y0': u(ly0),
        'data-libre-x1': u(lx1),
        'data-libre-y1': u(ly1),
        'data-nombre-largo': lineas.join('\n'),
        'data-nombre-corto': corto,
        'data-area': areaTxt,
        'data-compacto': compacto ? '1' : '0',
        'data-tam-min': f(tamArea),
        'data-tam-max': f(tamNombre),
        'data-w': f(wFondo),
        'data-h': f(hFondo),
        transform: `translate(${u(pt.x)} ${u(pt.y)})`,
      });
      gE.append(elSvg('rect', {
        x: f(-wFondo / 2), y: f(-hFondo / 2),
        width: f(wFondo), height: f(hFondo), rx: 6,
        class: 'pl-etiqueta-fondo',
      }));
      let yCur = -totalH / 2 + tamNombre * 0.78;
      for (const lin of lineas) {
        gE.append(elSvg('text', {
          x: 0, y: f(yCur),
          class: 'pl-etiqueta-nombre',
          'font-size': f(tamNombre),
          'text-anchor': 'middle',
        }, lin));
        yCur += inter;
      }
      gE.append(elSvg('text', {
        x: 0, y: f(yCur + 1),
        class: 'pl-etiqueta-area',
        'font-size': f(tamArea),
        'text-anchor': 'middle',
      }, areaTxt));
      capaEtiquetas.append(gE);
    }
  }
  raiz.append(capaEtiquetas);

  return { raiz, capaMuebles, capaSuelos, capaMuros, capaEtiquetas, capaCotas, anotaciones };
}

/** Genera un SVG autónomo en miniatura del plano arquitectónico para la portada. */
export function crearMiniaturaPlano(piso, { ariaLabel = '' } = {}) {
  const [minX, minY, maxX, maxY] = cajaPiso(piso);
  const pad = 0.55;
  const vb = `${u(minX - pad)} ${u(minY - pad)} ${u(maxX - minX + pad * 2)} ${u(maxY - minY + pad * 2)}`;
  const svg = elSvg('svg', {
    viewBox: vb,
    class: 'pl-miniatura',
    role: 'img',
    'aria-label': ariaLabel || piso.datos.proyecto.nombre,
  });
  const { raiz } = construirCapasPlano(piso, {
    miniatura: true,
    conMuebles: false,
    conCotas: false,
    conEtiquetas: false,
    conFalsosTechos: false,
  });
  svg.append(raiz);
  return svg;
}

export function ajustarCotas(capaCotas, cajasEt, pxPorMetro, pxPorU) {
  // 2. Cotas interiores: ocultas a escala general pequeña (móvil); al acercar, texto siempre >= 11,2 px
  const mostrarCotas = pxPorMetro >= 52;
  capaCotas.style.display = mostrarCotas ? '' : 'none';
  if (mostrarCotas) {
    const cotaPxObj = Math.min(12.6, Math.max(11.2, 10.6 + (pxPorMetro - 52) * 0.014));
    const escCota = cotaPxObj / (13.5 * pxPorU);
    const padCota = 3 / pxPorU;
    for (const gc of capaCotas.querySelectorAll('.pl-cota')) {
      const metros = Number(gc.getAttribute('data-metros')) || 0;
      const gt = gc.querySelector('.pl-cota-texto-g');
      if (!gt) continue;
      const cx = Number(gt.getAttribute('data-cx'));
      const cy = Number(gt.getAttribute('data-cy'));
      const rot = Number(gt.getAttribute('data-rot')) || 0;
      const w = (Number(gt.getAttribute('data-w')) || 44) * escCota;
      const h = (Number(gt.getAttribute('data-h')) || 18) * escCota;
      const cos = Math.abs(Math.cos(rot * Math.PI / 180)), sen = Math.abs(Math.sin(rot * Math.PI / 180));
      const hw = (cos * w + sen * h) / 2, hh = (cos * h + sen * w) / 2;
      const cadena = gc.hasAttribute('data-cadena');
      const cabe = cadena || metros * pxPorMetro >= 66;
      const pisaEt = cajasEt.some((et) => (
        Math.abs(et.x - cx) < et.hw + hw + padCota && Math.abs(et.y - cy) < et.hh + hh + padCota
      ));
      gc.style.display = cadena || (cabe && !pisaEt) ? '' : 'none';
      gt.style.display = pisaEt ? 'none' : '';
      if (cabe && !pisaEt) {
        if (cadena) cajasEt.push({ x: cx, y: cy, hw, hh });
        gt.setAttribute('transform', `translate(${f(cx)} ${f(cy)}) scale(${f(escCota)})${rot ? ` rotate(${rot})` : ''}`);
      }
    }
  }
}
