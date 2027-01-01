// Plano 2D interactivo en SVG.
// Contrato: crearPlano(contenedor, piso, { alTocarEspacio, alIrA, alMedir })
//   → { ponerMuebles, ponerMedidas, ponerPosicion, midiendo, ajustar, destruir }
import './plano.css';
import { num, cmMargen, aLocal, planta } from '../nucleo/piso.js';
import textosPlano from '../i18n/es/plano.js';
import {
  cajaPiso,
  cajaPoligono,
  puntoEntradaEspacio,
  puntosIman2D,
  carasIman2D,
  ajustarPuntoAIman2D,
  calcularEscalaGrafica,
  solidosEnCorte,
} from './geometria.js';
import { nombreReforma } from './reforma.js';
import { enVivienda } from './luces.js';
import { ajustarCotas, construirCapasPlano, elSvg, u, ESCALA_SVG } from './dibujo.js';

const t = (clave, datos = {}) =>
  (textosPlano[clave] ?? clave).replace(/\{(\w+)\}/g, (_, k) => datos[k] ?? `{${k}}`);

const f = (n) => Number(n.toFixed(2));
const OFFSET_DEDO_PX = 48;
const RETARDO_MIRA_MS = 220;
const UMBRAL_ARRASTRE_MEDIR_PX = 8;
const DURACION_RAMPA_MIRA_MS = 160;
const BASE_TAM_ETIQUETA = 12;

function nombreCortoEspacio(nombre) {
  const clave = `corto.${nombre}`;
  return textosPlano[clave] ?? nombre.replace(/\s*\([^)]*\)\s*/g, '').trim();
}

export function crearPlano(contenedor, piso, {
  alTocarEspacio = null,
  alIrA = null,
  alMedir = null,
} = {}) {
  const [minX, minY, maxX, maxY] = cajaPiso(piso);
  const conCotas = cajaPiso(piso, { acotar: true });
  const anchoPiso = maxX - minX;
  const altoPiso = maxY - minY;
  let imanes, caras, cajasPlanta, capaMuebles, capaEtiquetas, capaCotas, anotaciones;

  const raiz = document.createElement('div');
  raiz.className = 'pl-raiz';

  const svg = elSvg('svg', {
    class: 'pl-svg',
    role: 'application',
    'aria-label': t('aria.plano'),
    preserveAspectRatio: 'xMidYMid meet',
  });
  const capaMedidas = elSvg('g', { class: 'pl-capa-medidas' });
  const capaPosicion = elSvg('g', { class: 'pl-capa-posicion' });
  const capaMira = elSvg('g', { class: 'pl-mira' });
  /** Todo lo que sale de los datos. Se rehace si el piso cambia de versión. */
  function levantar(conMuebles) {
    imanes = puntosIman2D(piso);
    caras = carasIman2D(piso);
    cajasPlanta = [
      ...solidosEnCorte(piso).map((s) => cajaPoligono(s.poligono)),
      ...piso.datos.espacios.map((e) => cajaPoligono(e.poligono)),
    ];
    const capas = construirCapasPlano(piso, {
      miniatura: false,
      conMuebles,
      conCotas: true,
      conEtiquetas: true,
      conFalsosTechos: true,
      nombreCorto: nombreCortoEspacio,
    });
    ({ capaMuebles, capaEtiquetas, capaCotas, anotaciones } = capas);
    capas.raiz.append(capaMedidas, capaPosicion, capaMira);
    svg.replaceChildren(capas.raiz);
  }
  levantar(false);

  // Barra superior de ayuda en modo medir
  const barraMedir = document.createElement('div');
  barraMedir.className = 'pl-barra-medir';
  barraMedir.hidden = true;
  const barraMedirTexto = document.createElement('span');
  const barraMedirCancelar = document.createElement('button');
  barraMedirCancelar.type = 'button';
  barraMedirCancelar.className = 'pl-barra-medir-btn';
  barraMedirCancelar.textContent = t('medir.cancelar');
  barraMedirCancelar.hidden = true;
  barraMedir.append(barraMedirTexto, barraMedirCancelar);

  // Escala gráfica dinámica
  const escalaBox = document.createElement('div');
  escalaBox.className = 'pl-escala';
  escalaBox.setAttribute('aria-label', t('escala.titulo'));
  const escalaBarra = document.createElement('div');
  escalaBarra.className = 'pl-escala-barra';
  for (let i = 0; i < 4; i++) {
    const seg = document.createElement('span');
    seg.className = 'pl-escala-seg';
    seg.style.flex = '1';
    escalaBarra.append(seg);
  }
  const escalaMarcas = document.createElement('div');
  escalaMarcas.className = 'pl-escala-marcas';
  const marca0 = document.createElement('span');
  marca0.className = 'pl-escala-m0';
  marca0.textContent = '0';
  const marcaMitad = document.createElement('span');
  marcaMitad.className = 'pl-escala-mm';
  const marcaFin = document.createElement('span');
  marcaFin.className = 'pl-escala-mf';
  escalaMarcas.append(marca0, marcaMitad, marcaFin);
  escalaBox.append(escalaBarra, escalaMarcas);

  // Controles de zoom (+, −, ajustar)
  const controles = document.createElement('div');
  controles.className = 'pl-controles';
  controles.setAttribute('role', 'group');
  controles.setAttribute('aria-label', t('aria.controles'));

  const crearBtn = (simbolo, aria, accion, extraCls = '') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = extraCls ? `pl-btn ${extraCls}` : 'pl-btn';
    b.textContent = simbolo;
    b.setAttribute('aria-label', aria);
    b.addEventListener('click', accion);
    return b;
  };
  controles.append(
    crearBtn('+', t('zoom.mas'), () => hacerZoomCentro(1.35), 'pl-btn--zoom'),
    crearBtn('−', t('zoom.menos'), () => hacerZoomCentro(1 / 1.35), 'pl-btn--zoom'),
    crearBtn('⤢', t('zoom.ajustar'), () => ajustarCompleto()),
  );

  // Ficha de estancia, muro o medida
  const ficha = document.createElement('section');
  ficha.className = 'pl-ficha';
  ficha.hidden = true;
  ficha.setAttribute('aria-label', t('aria.ficha'));

  raiz.append(svg, barraMedir, escalaBox, controles, ficha);
  contenedor.append(raiz);

  // Estado de vista (en metros)
  const vista = { x: minX - 0.8, y: minY - 0.8, w: anchoPiso + 1.6, h: altoPiso + 1.6 };
  let anchoBase = anchoPiso + 1.6;
  let vistaMovidaPorUsuario = false;
  let apartada = null; // el plano se ha movido solo para no quedar bajo la ficha: { antes, x, y, w }
  let ajustadoEnVisible = false;
  let ultimoPxPorMetro = null;

  let activoEspacio = null;
  let activoMuro = null;
  let activaMedidaId = null;
  let modoMedir = false, medirLuz = false;
  let puntoA = null;
  let ultimoPuntoMira = null;
  let ultimoDedoMira = null;
  let medidasActuales = [];
  let posicionActual = null;

  function tamanoContenedorReal() {
    const r = svg.getBoundingClientRect();
    return { w: r.width || contenedor.clientWidth || 0, h: r.height || contenedor.clientHeight || 0 };
  }

  function tamanoContenedor() {
    const { w, h } = tamanoContenedorReal();
    return { w: Math.max(1, w || 360), h: Math.max(1, h || 480) };
  }

  function escalaPxPorU() {
    const { w: pxW, h: pxH } = tamanoContenedor();
    return Math.max(0.05, Math.min(pxW / (vista.w * ESCALA_SVG), pxH / (vista.h * ESCALA_SVG)));
  }

  function actualizarEscalaMedidas(pxPorU) {
    const esc = 1 / pxPorU;
    for (const capa of [capaMedidas, capaMira]) {
      for (const el of capa.querySelectorAll('.pl-mira-fijo')) {
        const cx = el.getAttribute('data-cx');
        const cy = el.getAttribute('data-cy');
        if (cx !== null && cy !== null) {
          el.setAttribute('transform', `translate(${cx} ${cy}) scale(${f(esc)})`);
        }
      }
    }
    separarEtiquetasMedidas(pxPorU);
  }

  /**
   * Cada rótulo de medida va pegado a su línea, sin tapar a otro ni salirse; si no cabe, sale al acercar.
   * Con el plano entero a la vista lleva solo la cifra; completo, al acercar o elegir la medida.
   */
  function separarEtiquetasMedidas(pxPorU) {
    const { w, h } = tamanoContenedor();
    const x0 = (w - vista.w * ESCALA_SVG * pxPorU) / 2 - u(vista.x) * pxPorU, y0 = (h - vista.h * ESCALA_SVG * pxPorU) / 2 - u(vista.y) * pxPorU;
    const cerca = (modoMedir || medirLuz) && anchoBase / vista.w > 1.6, puestas = [];
    const elegida = (el) => activaMedidaId && el.parentNode.dataset.id === activaMedidaId;
    // Primero la que se está midiendo, luego la elegida y las más nuevas.
    const todas = [...capaMira.querySelectorAll('.pl-medida-etiqueta'), ...[...capaMedidas.querySelectorAll('.pl-medida-etiqueta')].reverse().sort((a, b) => !!elegida(b) - !!elegida(a))];
    for (const el of todas) {
      const [ancho, alto] = pintarEtiquetaMedida(el, cerca || elegida(el));
      const [ax, ay, bx, by] = el.dataset.linea.split(' ').map((v, i) => Number(v) * pxPorU + (i % 2 ? y0 : x0));
      const largo = Math.hypot(bx - ax, by - ay), n = largo > 1 ? [(by - ay) / largo, (ax - bx) / largo] : [0, -1];
      const sep = Math.abs(n[0]) * ancho / 2 + Math.abs(n[1]) * alto / 2 + 4;
      let sitio = null;
      for (const vez of [1, -1, 2.4, -2.4]) for (const k of [0.5, 0.25, 0.75, 0, 1]) {
        if (sitio) break;
        const x = ax + (bx - ax) * k + n[0] * sep * vez, y = ay + (by - ay) * k + n[1] * sep * vez;
        const caja = [x - ancho / 2, y - alto / 2, x + ancho / 2, y + alto / 2];
        if (caja[0] < 2 || caja[1] < 2 || caja[2] > w - 2 || caja[3] > h - 2) continue;
        if (!puestas.some((c) => caja[0] < c[2] + 1 && caja[2] > c[0] - 1 && caja[1] < c[3] + 1 && caja[3] > c[1] - 1)) sitio = { x, y, caja };
      }
      el.style.display = sitio ? '' : 'none';
      if (!sitio) continue;
      puestas.push(sitio.caja);
      el.setAttribute('transform', `translate(${f((sitio.x - x0) / pxPorU)} ${f((sitio.y - y0) / pxPorU)}) scale(${f(1 / pxPorU)})`);
    }
  }

  function actualizarContenidoEtiqueta(el, lineas, areaTxt, mostrarArea, usarCorto) {
    const clave = `${lineas.join('|')}|${mostrarArea ? '1' : '0'}|${usarCorto ? 'c' : 'l'}`;
    if (el.dataset.claveRender === clave) {
      return {
        wBase: Number(el.dataset.wBase) || 60,
        hBase: Number(el.dataset.hBase) || 20,
      };
    }
    el.dataset.claveRender = clave;
    el.classList.toggle('pl-etiqueta--compacta', usarCorto && !mostrarArea);

    const tamNom = BASE_TAM_ETIQUETA;
    const tamArea = BASE_TAM_ETIQUETA * 0.88;
    const inter = tamNom * 1.15;
    const padX = usarCorto && !mostrarArea ? 6 : 11;
    const padY = usarCorto && !mostrarArea ? 3.5 : 7;
    const factorChar = usarCorto ? 0.53 : 0.56;
    const maxAncho = Math.max(
      ...lineas.map((l) => l.length * tamNom * factorChar),
      mostrarArea ? areaTxt.length * tamArea * 0.62 : 0,
    );
    const wBase = maxAncho + padX;
    const totalH = lineas.length * inter + (mostrarArea ? tamArea * 1.14 : 0);
    const hBase = totalH + padY;

    el.dataset.wBase = String(f(wBase));
    el.dataset.hBase = String(f(hBase));

    el.replaceChildren();
    el.append(elSvg('rect', {
      x: f(-wBase / 2), y: f(-hBase / 2),
      width: f(wBase), height: f(hBase), rx: usarCorto && !mostrarArea ? 3.5 : 5.5,
      class: 'pl-etiqueta-fondo',
    }));
    let yCur = -totalH / 2 + tamNom * 0.82;
    for (const lin of lineas) {
      el.append(elSvg('text', {
        x: 0, y: f(yCur),
        class: 'pl-etiqueta-nombre',
        'font-size': f(tamNom),
        'text-anchor': 'middle',
      }, lin));
      yCur += inter;
    }
    if (mostrarArea) {
      el.append(elSvg('text', {
        x: 0, y: f(yCur + 0.5),
        class: 'pl-etiqueta-area',
        'font-size': f(tamArea),
        'text-anchor': 'middle',
      }, areaTxt));
    }
    return { wBase, hBase };
  }

  function aplicarVista() {
    const { w: pxW, h: pxH } = tamanoContenedor();
    const esCompacto = pxH < 280 || pxW < 360;
    raiz.classList.toggle('pl-raiz--compacto', esCompacto);
    if (modoMedir) actualizarTextoBarraMedir(pxH < 280);

    svg.setAttribute('viewBox', `${u(vista.x)} ${u(vista.y)} ${u(vista.w)} ${u(vista.h)}`);
    const pxPorU = escalaPxPorU();
    const pxPorMetro = pxPorU * ESCALA_SVG;
    ultimoPxPorMetro = pxPorMetro;

    // 1. Rótulos de estancias: nombres cortos sin m² a escala general en móvil; cada rótulo dentro de su habitación
    const umbralLargo = pxW >= 700 ? 38 : 44;
    const usarCorto = pxPorMetro < umbralLargo;
    const mostrarAreaGlobal = pxPorMetro >= umbralLargo;
    const tamObjPx = usarCorto
      ? Math.min(11.4, Math.max(9.8, 7.6 + pxPorMetro * 0.11))
      : Math.min(13.2, Math.max(11.2, 10.2 + pxPorMetro * 0.025));

    const cajasEt = [];
    for (const el of capaEtiquetas.children) {
      const id = el.getAttribute('data-espacio');
      const esActiva = activoEspacio === id;
      const mostrarArea = mostrarAreaGlobal || esActiva;
      const cortoTxt = el.getAttribute('data-nombre-corto') || '';
      const largoRaw = el.getAttribute('data-nombre-largo') || cortoTxt;
      const lineas = usarCorto ? [cortoTxt] : largoRaw.split('\n');
      const areaTxt = el.getAttribute('data-area') || '';

      const { wBase, hBase } = actualizarContenidoEtiqueta(el, lineas, areaTxt, mostrarArea, usarCorto);

      const cx = Number(el.getAttribute('data-cx'));
      const cy = Number(el.getAttribute('data-cy'));
      const lx0 = Number(el.getAttribute('data-libre-x0'));
      const ly0 = Number(el.getAttribute('data-libre-y0'));
      const lx1 = Number(el.getAttribute('data-libre-x1'));
      const ly1 = Number(el.getAttribute('data-libre-y1'));
      const libreWpx = Math.max(1, (lx1 - lx0) * pxPorU);
      const libreHpx = Math.max(1, (ly1 - ly0) * pxPorU);

      const wObjPx = wBase * (tamObjPx / BASE_TAM_ETIQUETA);
      const hObjPx = hBase * (tamObjPx / BASE_TAM_ETIQUETA);
      const rot = libreWpx < wObjPx && libreHpx > wObjPx && !esActiva ? Number(el.dataset.angulo) || 0 : 0;
      const factorCabe = esActiva
        ? 1
        : Math.min(1, (libreWpx - 2) / Math.max(1, rot ? hObjPx : wObjPx), (libreHpx - 2) / Math.max(1, rot ? wObjPx : hObjPx));
      const tamFinalPx = tamObjPx * factorCabe;

      if (!esActiva && tamFinalPx < 7.3) {
        el.style.display = 'none';
        continue;
      }
      el.style.display = '';

      const esc = (tamFinalPx / BASE_TAM_ETIQUETA) / pxPorU;
      const hw = (rot ? hBase : wBase) * esc / 2;
      const hh = (rot ? wBase : hBase) * esc / 2;
      const margSvg = 1 / pxPorU;

      let x = cx;
      let y = cy;
      if (!esActiva) {
        if (lx1 - lx0 > (hw + margSvg) * 2) {
          x = Math.max(lx0 + hw + margSvg, Math.min(lx1 - hw - margSvg, cx));
        } else {
          x = (lx0 + lx1) / 2;
        }
        if (ly1 - ly0 > (hh + margSvg) * 2) {
          y = Math.max(ly0 + hh + margSvg, Math.min(ly1 - hh - margSvg, cy));
        } else {
          y = (ly0 + ly1) / 2;
        }
      }

      el.setAttribute('transform', `translate(${f(x)} ${f(y)}) scale(${f(esc)})${rot ? ` rotate(${rot})` : ''}`);
      cajasEt.push({ el, x, y, hw, hh });
    }

    ajustarCotas(capaCotas, cajasEt, pxPorMetro, pxPorU);

    // 3. Rótulos de medidas de usuario y mira: tamaño fijo en píxeles
    actualizarEscalaMedidas(pxPorU);
    actualizarEscalaGrafica(pxPorMetro, pxH < 280);
  }

  function actualizarEscalaGrafica(pxPorMetro, compactoAlto = false) {
    const info = calcularEscalaGrafica(pxPorMetro, compactoAlto
      ? { objetivoPx: 68, minPx: 52, maxPx: 100 }
      : { objetivoPx: 96, minPx: 72, maxPx: 148 });
    escalaBarra.style.width = `${info.barraPx}px`;
    escalaMarcas.style.width = `${info.barraPx}px`;
    marca0.textContent = info.etiqueta0;
    marcaMitad.textContent = info.etiquetaMitad;
    marcaFin.textContent = info.etiquetaFin;
  }

  function chocaConRectsPx(vistaCand, pxW, pxH, rectsPx) {
    const sx = pxW / vistaCand.w;
    const sy = pxH / vistaCand.h;
    for (const [x0, y0, x1, y1] of cajasPlanta) {
      const px0 = (x0 - vistaCand.x) * sx;
      const py0 = (y0 - vistaCand.y) * sy;
      const px1 = (x1 - vistaCand.x) * sx;
      const py1 = (y1 - vistaCand.y) * sy;
      for (const r of rectsPx) {
        if (px0 < r.der && px1 > r.izq && py0 < r.ab && py1 > r.arr) return true;
      }
    }
    return false;
  }

  function ajustarCompleto() {
    const real = tamanoContenedorReal();
    const pxW = Math.max(1, real.w || 360);
    const pxH = Math.max(1, real.h || 480);
    const esCompactoAlto = pxH < 280;
    const esCompacto = esCompactoAlto || pxW < 360;
    raiz.classList.toggle('pl-raiz--compacto', esCompacto);
    if (modoMedir) actualizarTextoBarraMedir(esCompactoAlto);

    const pad = esCompactoAlto ? 0.14 : 0.30;
    const [x0, y0, x1, y1] = Math.min(pxW / anchoPiso, pxH / altoPiso) >= 52
      ? conCotas : [minX, minY, maxX, maxY];
    const bw = x1 - x0 + pad * 2;
    const bh = y1 - y0 + pad * 2;

    const m = esCompactoAlto ? 6 : 12;
    const mBot = esCompactoAlto ? 8 : 16;
    const mSide = esCompactoAlto ? 8 : 18;
    const barraRect = barraMedir.getBoundingClientRect();
    const marco = svg.getBoundingClientRect();
    const barraH = !barraMedir.hidden && barraRect.height ? barraRect.bottom - marco.top + (esCompactoAlto ? 4 : 6) : m;
    const escRect = escalaBox.getBoundingClientRect();
    const ctlRect = controles.getBoundingClientRect();
    const escW = Math.max(escRect.width || 0, esCompacto ? 74 : 96);
    const escH = escRect.height || (esCompacto ? 28 : 38);
    const ctlW = ctlRect.width || 44;
    const ctlH = ctlRect.height || 44;

    const off = esCompacto ? 6 : 12;
    const suelo = pxH - Math.max(0, ctlRect.height ? marco.bottom - ctlRect.bottom - off : 0); // al medir en el móvil, los mandos suben
    const rectsObstaculo = [
      { izq: off - 4, arr: suelo - off - escH - 4, der: off + escW + 4, ab: suelo - off + 4 },
      { izq: pxW - off - ctlW - 4, arr: suelo - off - ctlH - 4, der: pxW - off + 4, ab: suelo - off + 4 },
    ];

    const candidatos = [
      { izq: m, der: m, arr: barraH, ab: Math.max(escH, ctlH) + mBot, exigirSinChoque: false },
      { izq: escW + mSide, der: ctlW + mSide, arr: barraH, ab: m, exigirSinChoque: false },
      { izq: m, der: m, arr: barraH, ab: m, exigirSinChoque: true },
      { izq: m, der: m, arr: barraH, ab: escH + mBot, exigirSinChoque: true },
      { izq: escW + mSide, der: m, arr: barraH, ab: m, exigirSinChoque: true },
      { izq: m, der: ctlW + mSide, arr: barraH, ab: m, exigirSinChoque: true },
    ];

    let mejor = null;
    for (const c of candidatos) {
      const libreW = Math.max(60, pxW - c.izq - c.der);
      const libreH = Math.max(60, suelo - c.arr - c.ab);
      const escala = Math.min(libreW / bw, libreH / bh);
      if (mejor && escala <= mejor.escala) continue;
      const vw = pxW / escala;
      const vh = pxH / escala;
      const fx = (c.izq + libreW / 2) / pxW;
      const fy = (c.arr + libreH / 2) / pxH;
      const vistaCand = {
        x: (x0 + x1) / 2 - fx * vw,
        y: (y0 + y1) / 2 - fy * vh,
        w: vw,
        h: vh,
      };
      if (c.exigirSinChoque && chocaConRectsPx(vistaCand, pxW, pxH, rectsObstaculo)) continue;
      mejor = { vistaCand, escala };
    }

    vista.x = mejor.vistaCand.x;
    vista.y = mejor.vistaCand.y;
    vista.w = mejor.vistaCand.w;
    vista.h = mejor.vistaCand.h;
    anchoBase = vista.w;
    vistaMovidaPorUsuario = false;
    if (real.w > 10 && real.h > 10) ajustadoEnVisible = true;
    aplicarVista();
  }

  function adaptarVistaAContenedor() {
    const real = tamanoContenedorReal();
    if (real.w <= 10 || real.h <= 10) return;
    if (!ajustadoEnVisible || !vistaMovidaPorUsuario || !ultimoPxPorMetro) {
      ajustarCompleto();
      return;
    }
    const cx = vista.x + vista.w / 2;
    const cy = vista.y + vista.h / 2;
    const nuevaW = real.w / ultimoPxPorMetro;
    const nuevaH = real.h / ultimoPxPorMetro;
    vista.w = nuevaW;
    vista.h = nuevaH;
    vista.x = cx - nuevaW / 2;
    vista.y = cy - nuevaH / 2;
    aplicarVista();
  }

  function ajustar({ forzar = false } = {}) {
    if (forzar || !ajustadoEnVisible || !vistaMovidaPorUsuario) {
      ajustarCompleto();
    } else {
      adaptarVistaAContenedor();
    }
  }

  function clienteAMundo(clientX, clientY, offsetYPx = 0) {
    const r = svg.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    const sx = (clientX - r.left) / w;
    const sy = (clientY - offsetYPx - r.top) / h;
    return [vista.x + sx * vista.w, vista.y + sy * vista.h];
  }

  function offsetSeguroParaDedo(clientY) {
    const r = svg.getBoundingClientRect();
    const barraH = !barraMedir.hidden ? barraMedir.getBoundingClientRect().bottom - r.top + 4 : 14;
    const techoSeguro = r.top + barraH + 16;
    const sueloSeguro = r.bottom - 16;
    if (clientY - OFFSET_DEDO_PX >= techoSeguro) return OFFSET_DEDO_PX;
    if (clientY + OFFSET_DEDO_PX <= sueloSeguro) return -OFFSET_DEDO_PX;
    return Math.max(0, clientY - techoSeguro);
  }

  function hacerZoomEn(factor, mundoX, mundoY) {
    const minW = 1.1;
    const maxW = Math.max(anchoPiso, altoPiso) * 3.2;
    const nuevaW = Math.max(minW, Math.min(maxW, vista.w / factor));
    const escalaReal = vista.w / nuevaW;
    const nuevaH = vista.h / escalaReal;
    vista.x = mundoX - (mundoX - vista.x) / escalaReal;
    vista.y = mundoY - (mundoY - vista.y) / escalaReal;
    vista.w = nuevaW;
    vista.h = nuevaH;
    vistaMovidaPorUsuario = true;
    aplicarVista();
  }

  function hacerZoomCentro(factor) {
    hacerZoomEn(factor, vista.x + vista.w / 2, vista.y + vista.h / 2);
  }

  function limpiarSeleccion({ repintar = true } = {}) {
    const teniaEspacio = Boolean(activoEspacio);
    if (activoEspacio) {
      svg.querySelector(`.pl-espacio[data-espacio="${activoEspacio}"]`)?.classList.remove('pl-espacio--activo');
      activoEspacio = null;
    }
    if (activoMuro) {
      for (const el of svg.querySelectorAll(`.pl-muro[data-muro="${activoMuro}"]`)) {
        el.classList.remove('pl-muro--activo');
      }
      activoMuro = null;
    }
    if (activaMedidaId) {
      svg.querySelector(`.pl-medida[data-id="${activaMedidaId}"]`)?.classList.remove('pl-medida--activa');
      activaMedidaId = null;
    }
    ficha.hidden = true;
    ficha.replaceChildren();
    // Sin ficha, el plano vuelve a donde estaba, salvo que se haya movido o ampliado a mano entretanto.
    const volver = apartada && ['x', 'y', 'w'].every((k) => vista[k] === apartada[k]);
    if (volver) Object.assign(vista, apartada.antes);
    apartada = null;
    if ((teniaEspacio || volver) && repintar) aplicarVista();
    else actualizarEscalaMedidas(escalaPxPorU());
    if (teniaEspacio) alTocarEspacio?.(null);
  }

  function crearBadgeFuente(fuente) {
    const badge = document.createElement('span');
    badge.className = `pl-etiqueta-fuente pl-etiqueta-fuente--${fuente}`;
    badge.textContent = t(`fuente.${fuente}`);
    return badge;
  }

  function mostrarFichaEspacio(id) {
    const e = piso.espacio.get(id);
    if (!e) return;
    limpiarSeleccion({ repintar: false });
    activoEspacio = id;
    svg.querySelector(`.pl-espacio[data-espacio="${id}"]`)?.classList.add('pl-espacio--activo');
    aplicarVista();

    const area = piso.superficie(id);
    const { cotas, union } = anotaciones.get(id) ?? {};
    const fuente = e.exterior ? e.techo.fuente : 'plano';
    const margen = e.exterior ? e.techo.margen : (piso.datos.fuentes.plano?.margen ?? 0.04);

    const cab = document.createElement('div');
    cab.className = 'pl-ficha-cab';
    const titWrap = document.createElement('div');
    const h3 = document.createElement('h3');
    h3.className = 'pl-ficha-titulo';
    h3.textContent = e.nombre;
    titWrap.append(h3);
    if (piso.datos.reforma) {
      const sub = document.createElement('p');
      sub.className = 'pl-ficha-sub';
      sub.textContent = nombreReforma(piso);
      titWrap.append(sub);
    }

    const btnCerrar = document.createElement('button');
    btnCerrar.type = 'button';
    btnCerrar.className = 'pl-ficha-cerrar';
    btnCerrar.setAttribute('aria-label', t('cerrar'));
    btnCerrar.textContent = '×';
    btnCerrar.addEventListener('click', () => limpiarSeleccion());
    cab.append(titWrap, btnCerrar);

    const dl = document.createElement('dl');
    dl.className = 'pl-ficha-datos';
    const ponerDato = (etiq, valor) => {
      const wrap = document.createElement('div');
      wrap.className = 'pl-ficha-dato';
      const dt = document.createElement('dt');
      dt.textContent = etiq;
      const dd = document.createElement('dd');
      dd.textContent = valor;
      wrap.append(dt, dd);
      dl.append(wrap);
    };
    ponerDato(t('ficha.superficie'), `${num(area, 2)} m²`);
    ponerDato(t('ficha.altura'), e.techo.z !== null ? `${num(e.techo.z, 2)} m` : t('ficha.exterior'));
    if (union) ponerDato(t('ficha.unida', { otra: piso.espacio.get(union.espacios.find((k) => k !== id)).nombre.toLowerCase() }), `${num(union.m2, 2)} m²`);
    else if (cotas) ponerDato(t('ficha.dimensiones'), `${num(cotas.ancho, 2)} × ${num(cotas.largo, 2)} m`);
    ponerDato(t('ficha.fiabilidad'), t(`fuente.corta.${fuente}`));

    ficha.append(cab, dl);

    if (e.techosBajos?.length) {
      const pBajo = document.createElement('p');
      pBajo.className = 'pl-ficha-nota';
      pBajo.textContent = t('ficha.alturaBajo', { z: num(e.techosBajos[0].z, 2) });
      ficha.append(pBajo);
    }

    const fiab = document.createElement('div');
    fiab.className = 'pl-ficha-fiab';
    fiab.append(crearBadgeFuente(fuente));
    const margenTxt = document.createElement('span');
    const entrePuntos = cmMargen(Math.hypot(margen, margen)); // de pared a pared, como al medir
    margenTxt.textContent = e.techo.z === null ? t('ficha.margen', { cm: entrePuntos }) : t('ficha.margenEstancia', { cm: entrePuntos, alto: cmMargen(e.techo.margen) });
    fiab.append(margenTxt);
    ficha.append(fiab);

    const acciones = document.createElement('div');
    acciones.className = 'pl-ficha-acciones';
    const btnEntrar = document.createElement('button');
    btnEntrar.type = 'button';
    btnEntrar.className = 'pl-btn pl-btn--acento';
    btnEntrar.textContent = t('entrar');
    btnEntrar.addEventListener('click', () => {
      const pt = puntoEntradaEspacio(piso, e);
      alIrA?.(pt);
    });
    acciones.append(btnEntrar);
    ficha.append(acciones);
    ficha.hidden = false;
    destapar(`.pl-espacio[data-espacio="${id}"]`);

    alTocarEspacio?.(id);
  }

  /** Si la ficha tapa la estancia o la medida elegida, mueve el plano lo justo hacia el hueco libre: encima o a la derecha. */
  function destapar(elegido) {
    const s = svg.querySelector(elegido).getBoundingClientRect();
    const fi = ficha.getBoundingClientRect(), v = svg.getBoundingClientRect(), aire = 10;
    if (s.left >= fi.right || s.right <= fi.left || s.top >= fi.bottom || s.bottom <= fi.top) return;
    const encima = (fi.top - v.top) * v.width > (v.right - fi.right) * v.height;
    const [x0, y0, x1, y1] = encima ? [v.left, v.top, v.right, fi.top] : [fi.right, v.top, v.right, v.bottom];
    const mover = (a, b, c, d) => b - a > d - c - 2 * aire ? (c + d - a - b) / 2 : Math.max(0, c + aire - a) + Math.min(0, d - aire - b);
    const pxPorMetro = escalaPxPorU() * ESCALA_SVG, antes = { x: vista.x, y: vista.y };
    if (encima) vista.y -= mover(s.top, s.bottom, y0, y1) / pxPorMetro;
    else vista.x -= mover(s.left, s.right, x0, x1) / pxPorMetro;
    aplicarVista();
    apartada = { antes, x: vista.x, y: vista.y, w: vista.w };
  }

  function mostrarFichaMuro(idMuro) {
    const m = piso.muro.get(idMuro);
    if (!m) return;
    limpiarSeleccion();
    activoMuro = idMuro;
    for (const el of svg.querySelectorAll(`.pl-muro[data-muro="${idMuro}"]`)) {
      el.classList.add('pl-muro--activo');
    }

    const [x0, y0, x1, y1] = cajaPoligono(planta(m).map(p => aLocal(m, p)));
    const grosor = Math.min(x1 - x0, y1 - y0);
    const margen = m.margen ?? piso.datos.fuentes[m.fuente]?.margen ?? 0.04;

    const cab = document.createElement('div');
    cab.className = 'pl-ficha-cab';
    const titWrap = document.createElement('div');
    const h3 = document.createElement('h3');
    h3.className = 'pl-ficha-titulo';
    h3.textContent = t(`muro.${m.tipo}`);
    const sub = document.createElement('p');
    sub.className = 'pl-ficha-sub';
    sub.textContent = t('ficha.muroTitulo');
    titWrap.append(h3, sub);

    const btnCerrar = document.createElement('button');
    btnCerrar.type = 'button';
    btnCerrar.className = 'pl-ficha-cerrar';
    btnCerrar.setAttribute('aria-label', t('cerrar'));
    btnCerrar.textContent = '×';
    btnCerrar.addEventListener('click', () => limpiarSeleccion());
    cab.append(titWrap, btnCerrar);

    const dl = document.createElement('dl');
    dl.className = 'pl-ficha-datos';
    const ponerDato = (etiq, valor) => {
      const wrap = document.createElement('div');
      wrap.className = 'pl-ficha-dato';
      const dt = document.createElement('dt');
      dt.textContent = etiq;
      const dd = document.createElement('dd');
      dd.textContent = valor;
      wrap.append(dt, dd);
      dl.append(wrap);
    };
    ponerDato(t('ficha.grosor'), `${Math.round(grosor * 100)} cm`);
    ponerDato(t('ficha.alturaMuro'), `${num(m.z[1] - m.z[0], 2)} m`);

    const explica = document.createElement('p');
    explica.className = 'pl-ficha-nota';
    explica.textContent = piso.datos.tiposDeMuro?.[m.tipo] ?? '';

    const fiab = document.createElement('div');
    fiab.className = 'pl-ficha-fiab';
    fiab.append(crearBadgeFuente(m.fuente));
    const margenTxt = document.createElement('span');
    margenTxt.textContent = t('ficha.margen', { cm: cmMargen(margen) });
    fiab.append(margenTxt);

    ficha.append(cab, dl, explica, fiab);
    ficha.hidden = false;
  }

  function mostrarFichaMedida(med) {
    if (!med?.a || !med?.b) return;
    limpiarSeleccion();
    activaMedidaId = med.id ?? '';
    if (activaMedidaId) {
      svg.querySelector(`.pl-medida[data-id="${activaMedidaId}"]`)?.classList.add('pl-medida--activa');
      actualizarEscalaMedidas(escalaPxPorU());
    }

    const res = piso.medir(med.a, med.b);
    const cab = document.createElement('div');
    cab.className = 'pl-ficha-cab';
    const titWrap = document.createElement('div');
    const h3 = document.createElement('h3');
    h3.className = 'pl-ficha-titulo';
    h3.textContent = `${num(res.metros, 2)} m`;
    const sub = document.createElement('p');
    sub.className = 'pl-ficha-sub';
    sub.textContent = t('ficha.medidaTitulo');
    titWrap.append(h3, sub);

    const btnCerrar = document.createElement('button');
    btnCerrar.type = 'button';
    btnCerrar.className = 'pl-ficha-cerrar';
    btnCerrar.setAttribute('aria-label', t('cerrar'));
    btnCerrar.textContent = '×';
    btnCerrar.addEventListener('click', () => limpiarSeleccion());
    cab.append(titWrap, btnCerrar);

    const dl = document.createElement('dl');
    dl.className = 'pl-ficha-datos';
    const ponerDato = (etiq, valor) => {
      const wrap = document.createElement('div');
      wrap.className = 'pl-ficha-dato';
      const dt = document.createElement('dt');
      dt.textContent = etiq;
      const dd = document.createElement('dd');
      dd.textContent = valor;
      wrap.append(dt, dd);
      dl.append(wrap);
    };
    ponerDato(t('ficha.distancia'), `${num(res.metros, 2)} m`);
    ponerDato(t('ficha.fiabilidad'), t(`fuente.corta.${res.fuente}`));
    if (res.vertical >= 0.005) {
      ponerDato(t('ficha.enPlanta'), `${num(res.horizontal, 2)} m`);
      ponerDato(t('ficha.diferenciaAltura'), `${num(res.vertical, 2)} m`);
    }

    ficha.append(cab, dl);
    if (med.nota) {
      const pNota = document.createElement('p');
      pNota.className = 'pl-ficha-nota';
      pNota.textContent = med.nota;
      ficha.append(pNota);
    }

    const fiab = document.createElement('div');
    fiab.className = 'pl-ficha-fiab';
    fiab.append(crearBadgeFuente(res.fuente));
    const margenTxt = document.createElement('span');
    margenTxt.textContent = t('ficha.margen', { cm: cmMargen(res.margen) });
    fiab.append(margenTxt);
    ficha.append(fiab);
    ficha.hidden = false;
    if (activaMedidaId) destapar('.pl-medida--activa');
  }

  function ajustarAIman(mundoX, mundoY, esTactil) {
    const pxPorMetro = escalaPxPorU() * ESCALA_SVG;
    const radioEsquina = Math.min(0.55, (esTactil ? 20 : 14) / Math.max(5, pxPorMetro));
    const radioCara = Math.min(0.35, (esTactil ? 15 : 10) / Math.max(5, pxPorMetro));
    return ajustarPuntoAIman2D(mundoX, mundoY, imanes, caras, { radioEsquina, radioCara, desde: puntoA });
  }

  function crearEtiquetaMedida(a, b, res) {
    const fuenteCls = res.fuente === 'tabla' ? 'plano' : res.fuente;
    const g = elSvg('g', { class: `pl-medida-etiqueta pl-medida--${fuenteCls}` });
    Object.assign(g.dataset, {
      linea: [a[0], a[1], b[0], b[1]].map(u).join(' '), fuente: fuenteCls,
      dist: `${num(res.metros, 2)} m`, meta: `±${cmMargen(res.margen)} cm · ${t(`fuente.corta.${res.fuente}`)}`,
    });
    return g;
  }

  /** Dibuja el rótulo centrado en su origen, en píxeles, y devuelve su ancho y su alto. */
  function pintarEtiquetaMedida(g, completa) {
    const { dist, meta, fuente } = g.dataset;
    const ancho = completa ? Math.max(dist.length * 8.4, meta.length * 6.8) + 18 : dist.length * 6.7 + 8, alto = completa ? 36 : 17;
    if (g.childElementCount !== (completa ? 3 : 2)) {
      g.classList.toggle('pl-medida-etiqueta--compacta', !completa);
      g.replaceChildren(
        elSvg('rect', { x: f(-ancho / 2), y: -alto / 2, width: f(ancho), height: alto, rx: completa ? 6 : 4, class: `pl-medida-etiqueta-caja pl-medida--${fuente}` }),
        elSvg('text', { x: 0, y: completa ? -4 : 4, class: 'pl-medida-etiqueta-dist', 'text-anchor': 'middle' }, dist),
      );
      if (completa) g.append(elSvg('text', { x: 0, y: 11, class: 'pl-medida-etiqueta-meta', fill: `var(--${fuente})`, 'text-anchor': 'middle' }, meta));
    }
    return [ancho, alto];
  }

  function dibujarMira(dedoPt, miraRes) {
    capaMira.replaceChildren();
    if (!modoMedir) return;
    if (puntoA) {
      const gA = elSvg('g', { class: 'pl-mira-fijo', 'data-cx': u(puntoA[0]), 'data-cy': u(puntoA[1]) });
      gA.append(
        elSvg('circle', { cx: 0, cy: 0, r: 7, class: 'pl-mira-iman' }),
        elSvg('circle', { cx: 0, cy: 0, r: 2.5, class: 'pl-mira-centro' }),
      );
      capaMira.append(gA);
    }
    if (!miraRes) {
      actualizarEscalaMedidas(escalaPxPorU());
      return;
    }
    const [mx, my] = miraRes.p;
    if (dedoPt && Math.hypot(dedoPt[0] - mx, dedoPt[1] - my) > 0.02) {
      capaMira.append(elSvg('line', { x1: u(dedoPt[0]), y1: u(dedoPt[1]), x2: u(mx), y2: u(my), class: 'pl-mira-tallo' }));
    }
    if (puntoA) {
      capaMira.append(elSvg('line', { x1: u(puntoA[0]), y1: u(puntoA[1]), x2: u(mx), y2: u(my), class: 'pl-mira-linea' }));
      const dist = Math.hypot(mx - puntoA[0], my - puntoA[1]);
      if (dist > 0.05) {
        const res = piso.medir(puntoA, [mx, my, 0]);
        capaMira.append(crearEtiquetaMedida(puntoA, [mx, my], res));
      }
    }

    // Cruz y aro en píxeles CSS constantes para que siempre esté nítida y a la vista en cualquier zoom
    const gCruz = elSvg('g', { class: 'pl-mira-fijo', 'data-cx': u(mx), 'data-cy': u(my) });
    const arm = 14;
    gCruz.append(
      elSvg('line', { x1: -arm, y1: 0, x2: arm, y2: 0, class: 'pl-mira-cruz-halo' }),
      elSvg('line', { x1: 0, y1: -arm, x2: 0, y2: arm, class: 'pl-mira-cruz-halo' }),
    );
    if (miraRes.iman) {
      gCruz.append(elSvg('circle', { cx: 0, cy: 0, r: 9, class: 'pl-mira-iman' }));
    } else {
      gCruz.append(elSvg('circle', { cx: 0, cy: 0, r: 7.5, class: 'pl-mira-aro' }));
    }
    gCruz.append(
      elSvg('line', { x1: -arm, y1: 0, x2: arm, y2: 0, class: 'pl-mira-cruz' }),
      elSvg('line', { x1: 0, y1: -arm, x2: 0, y2: arm, class: 'pl-mira-cruz' }),
    );
    capaMira.append(gCruz);
    actualizarEscalaMedidas(escalaPxPorU());
  }

  function renderMedidas() {
    capaMedidas.replaceChildren();
    for (const m of medidasActuales) {
      if (!m?.a || !m?.b) continue;
      const res = piso.medir(m.a, m.b);
      const fuenteCls = res.fuente === 'tabla' ? 'plano' : res.fuente;
      const g = elSvg('g', { class: `pl-medida pl-medida--${fuenteCls}`, 'data-id': m.id ?? '' });
      const [ax, ay] = m.a, [bx, by] = m.b;
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * 0.09, ny = (dx / len) * 0.09;
      g.append(
        elSvg('line', { x1: u(ax), y1: u(ay), x2: u(bx), y2: u(by), class: 'pl-medida-hit' }),
        elSvg('line', { x1: u(ax), y1: u(ay), x2: u(bx), y2: u(by), class: `pl-medida-linea pl-medida--${fuenteCls}` }),
        elSvg('line', { x1: u(ax - nx), y1: u(ay - ny), x2: u(ax + nx), y2: u(ay + ny), class: `pl-medida-remate pl-medida--${fuenteCls}` }),
        elSvg('line', { x1: u(bx - nx), y1: u(by - ny), x2: u(bx + nx), y2: u(by + ny), class: `pl-medida-remate pl-medida--${fuenteCls}` }),
        elSvg('circle', { cx: u(ax), cy: u(ay), r: u(0.055), fill: `var(--${fuenteCls})`, class: 'pl-medida-punto' }),
        elSvg('circle', { cx: u(bx), cy: u(by), r: u(0.055), fill: `var(--${fuenteCls})`, class: 'pl-medida-punto' }),
        crearEtiquetaMedida(m.a, m.b, res),
      );
      capaMedidas.append(g);
    }
    actualizarEscalaMedidas(escalaPxPorU());
  }

  /** Sin medir, las guardadas quedan de fondo. */
  function atenuarMedidas() {
    capaMedidas.classList.toggle('pl-capa-medidas--fondo', !modoMedir && !medirLuz);
    actualizarEscalaMedidas(escalaPxPorU());
  }

  function renderPosicion() {
    capaPosicion.replaceChildren();
    if (!posicionActual) return;
    const { x, y, rumbo = 0 } = posicionActual;
    const grad = (rumbo * 180) / Math.PI;
    const g = elSvg('g', {
      class: 'pl-posicion',
      transform: `translate(${u(x)} ${u(y)}) rotate(${f(grad)})`,
      'aria-label': t('posicion.aria'),
    });
    const radio = 0.85, sem = 0.52;
    const cx1 = -Math.sin(sem) * radio, cy1 = -Math.cos(sem) * radio;
    const cx2 = Math.sin(sem) * radio, cy2 = -Math.cos(sem) * radio;
    g.append(
      elSvg('path', { d: `M 0 0 L ${u(cx1)} ${u(cy1)} A ${u(radio)} ${u(radio)} 0 0 1 ${u(cx2)} ${u(cy2)} Z`, class: 'pl-posicion-cono' }),
      elSvg('circle', { cx: 0, cy: 0, r: u(0.14), class: 'pl-posicion-aro' }),
      elSvg('circle', { cx: 0, cy: 0, r: u(0.08), class: 'pl-posicion-punto' }),
    );
    capaPosicion.append(g);
  }

  function actualizarTextoBarraMedir(compactoAlto = false) {
    barraMedirTexto.textContent = puntoA
      ? t('medir.ayudaFin')
      : t(escalaPxPorU() * ESCALA_SVG < 40 ? 'medir.ayudaAcercar' // 6 px de dedo serían más de 15 cm
        : compactoAlto ? 'medir.ayudaInicioCorta' : 'medir.ayudaInicio');
  }

  function actualizarBarraMedir() {
    barraMedir.hidden = !modoMedir;
    const { h } = tamanoContenedor();
    actualizarTextoBarraMedir(h < 280);
    barraMedirCancelar.hidden = !puntoA;
  }

  barraMedirCancelar.addEventListener('click', () => {
    puntoA = null;
    actualizarBarraMedir();
    dibujarMira(null, null);
  });

  // Gestos táctiles y ratón: arrastrar, pellizcar, rueda y doble toque
  const punteros = new Map();
  let gesto = null;
  let ultimoToque = { tiempo: 0, x: 0, y: 0 };

  function detenerAnimacionMira(g) {
    if (!g) return;
    if (g.timerMira !== null && g.timerMira !== undefined) {
      clearTimeout(g.timerMira);
      g.timerMira = null;
    }
    if (g.rafMira !== null && g.rafMira !== undefined) {
      cancelAnimationFrame(g.rafMira);
      g.rafMira = null;
    }
  }

  function actualizarMiraTactil(g) {
    if (!g || !modoMedir) return;
    const dedo = clienteAMundo(g.xAct, g.yAct, 0);
    const mira = clienteAMundo(g.xAct, g.yAct, g.offsetActual);
    ultimoDedoMira = dedo;
    ultimoPuntoMira = ajustarAIman(mira[0], mira[1], true);
    dibujarMira(dedo, ultimoPuntoMira);
  }

  function activarMiraTactil(g) {
    if (!g || g.miraActiva || !modoMedir) return;
    if (g.timerMira !== null && g.timerMira !== undefined) {
      clearTimeout(g.timerMira);
      g.timerMira = null;
    }
    g.miraActiva = true;
    g.tMiraInicio = performance.now();
    g.offsetObjetivo = offsetSeguroParaDedo(g.yAct);
    g.offsetActual = 0;

    const paso = (ahora) => {
      if (gesto !== g || !g.miraActiva || !modoMedir) {
        g.rafMira = null;
        return;
      }
      g.offsetObjetivo = offsetSeguroParaDedo(g.yAct);
      const tNorm = Math.min(1, (ahora - g.tMiraInicio) / DURACION_RAMPA_MIRA_MS);
      const suave = 1 - (1 - tNorm) ** 3;
      g.offsetActual = g.offsetObjetivo * suave;
      actualizarMiraTactil(g);
      if (tNorm < 1) {
        g.rafMira = requestAnimationFrame(paso);
      } else {
        g.rafMira = null;
      }
    };
    actualizarMiraTactil(g);
    g.rafMira = requestAnimationFrame(paso);
  }

  function alBajar(ev) {
    if (ev.button > 0) return;
    svg.setPointerCapture?.(ev.pointerId);
    punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, tipo: ev.pointerType });

    if (punteros.size === 1) {
      detenerAnimacionMira(gesto);
      gesto = {
        tipo: 'arrastre',
        x0: ev.clientX,
        y0: ev.clientY,
        xAct: ev.clientX,
        yAct: ev.clientY,
        vx0: vista.x,
        vy0: vista.y,
        movido: false,
        pointerType: ev.pointerType,
        objetivo: ev.target,
        miraActiva: false,
        offsetActual: 0,
        offsetObjetivo: OFFSET_DEDO_PX,
        timerMira: null,
        rafMira: null,
      };
      if (modoMedir && ev.pointerType === 'touch') {
        const gLocal = gesto;
        gLocal.timerMira = setTimeout(() => {
          if (gesto === gLocal && punteros.size === 1 && modoMedir) {
            activarMiraTactil(gLocal);
          }
        }, RETARDO_MIRA_MS);
      }
    } else if (punteros.size === 2) {
      detenerAnimacionMira(gesto);
      const [a, b] = [...punteros.values()];
      gesto = {
        tipo: 'pellizco',
        dist0: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        mid0: [(a.x + b.x) / 2, (a.y + b.y) / 2],
        vista0: { ...vista },
      };
      ultimoPuntoMira = null;
      ultimoDedoMira = null;
      dibujarMira(null, null);
    }
  }

  function alMover(ev) {
    if (!punteros.has(ev.pointerId)) {
      if (modoMedir && ev.pointerType !== 'touch') {
        const m = clienteAMundo(ev.clientX, ev.clientY, 0);
        ultimoPuntoMira = ajustarAIman(m[0], m[1], false);
        dibujarMira(null, ultimoPuntoMira);
      }
      return;
    }
    punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, tipo: ev.pointerType });

    if (gesto?.tipo === 'arrastre' && punteros.size === 1) {
      const dxPx = ev.clientX - gesto.x0;
      const dyPx = ev.clientY - gesto.y0;
      gesto.xAct = ev.clientX;
      gesto.yAct = ev.clientY;
      const distPx = Math.hypot(dxPx, dyPx);
      if (distPx > 6) gesto.movido = true;

      if (modoMedir && ev.pointerType === 'touch') {
        if (!gesto.miraActiva && distPx > UMBRAL_ARRASTRE_MEDIR_PX) {
          activarMiraTactil(gesto);
        } else if (gesto.miraActiva) {
          if (gesto.rafMira === null) {
            gesto.offsetActual = offsetSeguroParaDedo(ev.clientY);
          }
          actualizarMiraTactil(gesto);
        }
        return;
      }

      if (gesto.movido) {
        const { w: pxW, h: pxH } = tamanoContenedor();
        vista.x = gesto.vx0 - (dxPx / pxW) * vista.w;
        vista.y = gesto.vy0 - (dyPx / pxH) * vista.h;
        vistaMovidaPorUsuario = true;
        aplicarVista();
      }
    } else if (gesto?.tipo === 'pellizco' && punteros.size === 2) {
      const [a, b] = [...punteros.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const factor = dist / gesto.dist0;
      const minW = 1.1, maxW = Math.max(anchoPiso, altoPiso) * 3.2;
      const nuevaW = Math.max(minW, Math.min(maxW, gesto.vista0.w / factor));
      const escala = gesto.vista0.w / nuevaW;
      const nuevaH = gesto.vista0.h / escala;

      const r = svg.getBoundingClientRect();
      const midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2;
      const fx0 = (gesto.mid0[0] - r.left) / Math.max(1, r.width);
      const fy0 = (gesto.mid0[1] - r.top) / Math.max(1, r.height);
      const fx1 = (midX - r.left) / Math.max(1, r.width);
      const fy1 = (midY - r.top) / Math.max(1, r.height);
      const mundoMidX = gesto.vista0.x + fx0 * gesto.vista0.w;
      const mundoMidY = gesto.vista0.y + fy0 * gesto.vista0.h;
      vista.w = nuevaW;
      vista.h = nuevaH;
      vista.x = mundoMidX - fx1 * nuevaW;
      vista.y = mundoMidY - fy1 * nuevaH;
      vistaMovidaPorUsuario = true;
      aplicarVista();
    }
  }

  function confirmarPuntoMedida(ev, offsetYPx = 0) {
    const esTactil = ev.pointerType === 'touch';
    const m = clienteAMundo(ev.clientX, ev.clientY, offsetYPx);
    const res = ajustarAIman(m[0], m[1], esTactil);
    if (!enVivienda(piso, res.p)) { alMedir?.(null); return; }
    if (!puntoA) {
      puntoA = res.p;
      actualizarBarraMedir();
      dibujarMira(null, null);
    } else {
      const a = puntoA;
      const b = res.p;
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= 0.02) {
        puntoA = null;
        actualizarBarraMedir();
        dibujarMira(null, null);
        alMedir?.(a, b);
      }
    }
  }

  function alSubir(ev) {
    const gActual = gesto;
    detenerAnimacionMira(gActual);
    const fueUnSoloPuntero = punteros.size === 1 && gActual?.tipo === 'arrastre';
    punteros.delete(ev.pointerId);

    if (fueUnSoloPuntero) {
      if (modoMedir) {
        if (ev.pointerType === 'touch') {
          const offset = gActual.miraActiva ? gActual.offsetActual : 0;
          confirmarPuntoMedida(ev, offset);
        } else if (!gActual.movido) {
          confirmarPuntoMedida(ev, 0);
        }
      } else if (medirLuz && !gActual.movido) {
        const punto = clienteAMundo(ev.clientX, ev.clientY, 0);
        const e = piso.espacioEn(...punto);
        if (e) alTocarEspacio?.(e.id, punto);
        else alMedir?.(null);
      } else if (!gActual.movido) {
        const ahora = Date.now();
        const doble = ahora - ultimoToque.tiempo < 320 && Math.hypot(ev.clientX - ultimoToque.x, ev.clientY - ultimoToque.y) < 36;
        ultimoToque = { tiempo: doble ? 0 : ahora, x: ev.clientX, y: ev.clientY };

        if (doble) {
          if (anchoBase / vista.w > 2.2) {
            ajustarCompleto();
          } else {
            const [mx, my] = clienteAMundo(ev.clientX, ev.clientY, 0);
            hacerZoomEn(1.85, mx, my);
          }
        } else {
          const obj = gActual.objetivo;
          const elMedida = obj?.closest?.('.pl-medida');
          const idMuro = obj?.getAttribute?.('data-muro');
          const idEspacio = obj?.getAttribute?.('data-espacio');
          if (elMedida) {
            const idMed = elMedida.getAttribute('data-id');
            const med = medidasActuales.find((m) => (m.id ?? '') === idMed);
            if (med) mostrarFichaMedida(med);
          } else if (idMuro) mostrarFichaMuro(idMuro);
          else if (idEspacio) mostrarFichaEspacio(idEspacio);
          else limpiarSeleccion();
        }
      }
    }
    if (punteros.size === 0) gesto = null;
  }

  function alCancelar(ev) {
    detenerAnimacionMira(gesto);
    punteros.delete(ev.pointerId);
    if (punteros.size === 0) {
      gesto = null;
      if (modoMedir) dibujarMira(null, null);
    }
  }

  function alRueda(ev) {
    ev.preventDefault();
    const [mx, my] = clienteAMundo(ev.clientX, ev.clientY, 0);
    const factor = ev.deltaY < 0 ? 1.18 : 1 / 1.18;
    hacerZoomEn(factor, mx, my);
  }

  svg.addEventListener('pointerdown', alBajar);
  svg.addEventListener('pointermove', alMover);
  svg.addEventListener('pointerup', alSubir);
  svg.addEventListener('pointercancel', alCancelar);
  svg.addEventListener('wheel', alRueda, { passive: false });

  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => {
      const real = tamanoContenedorReal();
      if (real.w <= 10 || real.h <= 10) return;
      if (!ajustadoEnVisible || !vistaMovidaPorUsuario) {
        ajustarCompleto();
      } else {
        adaptarVistaAContenedor();
      }
    });
    ro.observe(raiz);
  }

  ajustarCompleto();

  return {
    entreParedes(si) { medirLuz = si; if (si) limpiarSeleccion(); atenuarMedidas(); },
    cerrarFicha() { limpiarSeleccion(); },
    get muebles() { return capaMuebles.style.display !== 'none'; },
    ponerMuebles(bool) {
      capaMuebles.style.display = bool ? '' : 'none';
    },
    ponerMedidas(medidas) {
      medidasActuales = Array.isArray(medidas) ? medidas : [];
      if (activaMedidaId && !medidasActuales.some((m) => (m.id ?? '') === activaMedidaId)) {
        limpiarSeleccion();
      }
      renderMedidas();
    },
    ponerPosicion(pos) {
      posicionActual = pos ?? null;
      renderPosicion();
    },
    midiendo(bool) {
      modoMedir = Boolean(bool);
      detenerAnimacionMira(gesto);
      puntoA = null;
      ultimoPuntoMira = null;
      ultimoDedoMira = null;
      raiz.classList.toggle('pl-raiz--midiendo', modoMedir);
      if (modoMedir) limpiarSeleccion();
      actualizarBarraMedir();
      dibujarMira(null, null);
      atenuarMedidas();
    },
    ajustar,
    /** El piso ha cambiado de versión: mismo encuadre y, si había una ficha de estancia, la misma al día. */
    renovar() {
      const id = activoEspacio;
      limpiarSeleccion({ repintar: false });
      levantar(capaMuebles.style.display !== 'none');
      renderMedidas();
      renderPosicion();
      aplicarVista();
      if (id) mostrarFichaEspacio(id);
    },
    destruir() {
      detenerAnimacionMira(gesto);
      ro?.disconnect();
      svg.removeEventListener('pointerdown', alBajar);
      svg.removeEventListener('pointermove', alMover);
      svg.removeEventListener('pointerup', alSubir);
      svg.removeEventListener('pointercancel', alCancelar);
      svg.removeEventListener('wheel', alRueda);
      raiz.remove();
    },
  };
}
