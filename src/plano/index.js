// Plano 2D interactivo en SVG.
// Contrato: crearPlano(contenedor, piso, { alTocarEspacio, alIrA, alMedir })
//   → { ponerMuebles, ponerMedidas, ponerPosicion, midiendo, ajustar, destruir }
import './plano.css';
import { num } from '../nucleo/piso.js';
import textosPlano from '../i18n/es/plano.js';
import {
  cajaPiso,
  cotasInterioresEspacio,
  puntoEntradaEspacio,
  puntosIman2D,
} from './geometria.js';
import { construirCapasPlano, elSvg, u, ESCALA_SVG } from './dibujo.js';

const t = (clave, datos = {}) =>
  (textosPlano[clave] ?? clave).replace(/\{(\w+)\}/g, (_, k) => datos[k] ?? `{${k}}`);

const f = (n) => Number(n.toFixed(2));
const ESCALAS_BONITAS = [0.2, 0.5, 1, 2, 5, 10];
const OFFSET_DEDO_PX = 48;

export function crearPlano(contenedor, piso, {
  alTocarEspacio = null,
  alIrA = null,
  alMedir = null,
} = {}) {
  const [minX, minY, maxX, maxY] = cajaPiso(piso);
  const anchoPiso = maxX - minX;
  const altoPiso = maxY - minY;
  const imanes = puntosIman2D(piso);

  const raiz = document.createElement('div');
  raiz.className = 'pl-raiz';

  const svg = elSvg('svg', {
    class: 'pl-svg',
    role: 'application',
    'aria-label': t('aria.plano'),
    preserveAspectRatio: 'xMidYMid meet',
  });
  const { raiz: capas, capaMuebles, capaEtiquetas, capaCotas } = construirCapasPlano(piso, {
    miniatura: false,
    conMuebles: false,
    conCotas: true,
    conEtiquetas: true,
    conFalsosTechos: true,
  });
  const capaMedidas = elSvg('g', { class: 'pl-capa-medidas' });
  const capaPosicion = elSvg('g', { class: 'pl-capa-posicion' });
  const capaMira = elSvg('g', { class: 'pl-mira' });
  capas.append(capaMedidas, capaPosicion, capaMira);
  svg.append(capas);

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
  marca0.textContent = '0';
  const marcaMitad = document.createElement('span');
  const marcaFin = document.createElement('span');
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
    crearBtn('⤢', t('zoom.ajustar'), () => ajustar()),
  );

  // Ficha de estancia o muro
  const ficha = document.createElement('section');
  ficha.className = 'pl-ficha';
  ficha.hidden = true;
  ficha.setAttribute('aria-label', t('aria.ficha'));

  raiz.append(svg, barraMedir, escalaBox, controles, ficha);
  contenedor.append(raiz);

  // Estado de vista (en metros)
  const vista = { x: minX - 0.8, y: minY - 0.8, w: anchoPiso + 1.6, h: altoPiso + 1.6 };
  let anchoBase = anchoPiso + 1.6;
  let activoEspacio = null;
  let activoMuro = null;
  let modoMedir = false;
  let puntoA = null;
  let ultimoPuntoMira = null;
  let medidasActuales = [];
  let posicionActual = null;

  function tamanoContenedor() {
    const r = svg.getBoundingClientRect();
    return { w: Math.max(1, r.width || contenedor.clientWidth || 360), h: Math.max(1, r.height || contenedor.clientHeight || 480) };
  }

  function escalaPxPorU() {
    const { w: pxW, h: pxH } = tamanoContenedor();
    return Math.max(0.05, Math.min(pxW / (vista.w * ESCALA_SVG), pxH / (vista.h * ESCALA_SVG)));
  }

  function actualizarEscalaMedidas(pxPorU) {
    const esc = 1 / pxPorU;
    for (const capa of [capaMedidas, capaMira]) {
      for (const el of capa.querySelectorAll('.pl-medida-etiqueta')) {
        const cx = el.getAttribute('data-cx');
        const cy = el.getAttribute('data-cy');
        if (cx !== null && cy !== null) {
          el.setAttribute('transform', `translate(${cx} ${cy}) scale(${f(esc)})`);
        }
      }
    }
  }

  function aplicarVista() {
    svg.setAttribute('viewBox', `${u(vista.x)} ${u(vista.y)} ${u(vista.w)} ${u(vista.h)}`);
    const pxPorU = escalaPxPorU();
    const pxPorMetro = pxPorU * ESCALA_SVG;

    // 1. Rótulos de estancias: siempre >= 11,2 px en pantalla y separados si se rozan en móvil
    const areaPxObj = Math.min(13.2, Math.max(11.2, 10.2 + pxPorMetro * 0.028));
    const cajasEt = [];
    for (const el of capaEtiquetas.children) {
      const cx = Number(el.getAttribute('data-cx'));
      const cy = Number(el.getAttribute('data-cy'));
      const tamMin = Number(el.getAttribute('data-tam-min')) || 15;
      const esc = areaPxObj / (tamMin * pxPorU);
      const hw = ((Number(el.getAttribute('data-w')) || 80) * esc) / 2;
      const hh = ((Number(el.getAttribute('data-h')) || 40) * esc) / 2;
      cajasEt.push({ el, x: cx, y: cy, ox: cx, oy: cy, hw, hh, esc });
    }
    const padSep = 4 / pxPorU;
    for (let it = 0; it < 6; it++) {
      for (let i = 0; i < cajasEt.length; i++) {
        for (let j = i + 1; j < cajasEt.length; j++) {
          const a = cajasEt[i], b = cajasEt[j];
          const dx = b.x - a.x, dy = b.y - a.y;
          const ox = a.hw + b.hw + padSep - Math.abs(dx);
          const oy = a.hh + b.hh + padSep - Math.abs(dy);
          if (ox > 0 && oy > 0) {
            if (ox < oy) {
              const s = dx >= 0 ? 1 : -1;
              a.x -= s * ox * 0.5;
              b.x += s * ox * 0.5;
            } else {
              const s = dy >= 0 ? 1 : -1;
              a.y -= s * oy * 0.5;
              b.y += s * oy * 0.5;
            }
          }
        }
      }
    }
    for (const c of cajasEt) {
      c.el.setAttribute('transform', `translate(${f(c.x)} ${f(c.y)}) scale(${f(c.esc)})`);
    }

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
        const hw = (rot ? h : w) / 2;
        const hh = (rot ? w : h) / 2;
        const cabe = metros * pxPorMetro >= 66;
        const pisaEt = cajasEt.some((et) => (
          Math.abs(et.x - cx) < et.hw + hw + padCota && Math.abs(et.y - cy) < et.hh + hh + padCota
        ));
        gc.style.display = cabe && !pisaEt ? '' : 'none';
        if (cabe && !pisaEt) {
          gt.setAttribute('transform', `translate(${f(cx)} ${f(cy)}) scale(${f(escCota)})${rot ? ` rotate(${rot})` : ''}`);
        }
      }
    }

    // 3. Rótulos de medidas de usuario: tamaño fijo en píxeles (>= 11 px en cualquier zoom)
    actualizarEscalaMedidas(pxPorU);
    actualizarEscalaGrafica(pxPorMetro);
  }

  function actualizarEscalaGrafica(pxPorMetro) {
    const objetivoPx = 84;
    let mejorM = 1;
    let mejorDif = Infinity;
    for (const m of ESCALAS_BONITAS) {
      const px = m * pxPorMetro;
      const dif = Math.abs(px - objetivoPx);
      if (px >= 42 && px <= 145 && dif < mejorDif) { mejorDif = dif; mejorM = m; }
    }
    const barraPx = Math.max(40, Math.min(150, Math.round(mejorM * pxPorMetro)));
    escalaBarra.style.width = `${barraPx}px`;
    const dec = mejorM < 1 ? 1 : 0;
    marcaMitad.textContent = num(mejorM / 2, mejorM === 1 ? 1 : dec);
    marcaFin.textContent = `${num(mejorM, dec)} m`;
  }

  function ajustar() {
    const { w: pxW, h: pxH } = tamanoContenedor();
    const pad = 0.35;
    const bw = anchoPiso + pad * 2;
    const bh = altoPiso + pad * 2;

    // Dejar todo el piso en la zona libre de barra de medida, escala gráfica y controles
    const barraH = !barraMedir.hidden
      ? (barraMedir.getBoundingClientRect().height || barraMedir.offsetHeight || 48) + 18
      : 12;
    const escRect = escalaBox.getBoundingClientRect();
    const ctlRect = controles.getBoundingClientRect();
    const escW = escRect.width || 110;
    const escH = escRect.height || 38;
    const ctlW = ctlRect.width || 44;
    const ctlH = ctlRect.height || 44;

    const candidatos = [
      { izq: 12, der: 12, arr: barraH, ab: Math.max(escH, ctlH) + 22 },
      { izq: escW + 24, der: ctlW + 24, arr: barraH, ab: 16 },
    ];
    let mejor = null;
    for (const c of candidatos) {
      const libreW = Math.max(60, pxW - c.izq - c.der);
      const libreH = Math.max(60, pxH - c.arr - c.ab);
      const escala = Math.min(libreW / bw, libreH / bh);
      if (!mejor || escala > mejor.escala) {
        mejor = { ...c, libreW, libreH, escala };
      }
    }

    const vw = pxW / mejor.escala;
    const vh = pxH / mejor.escala;
    const fx = (mejor.izq + mejor.libreW / 2) / pxW;
    const fy = (mejor.arr + mejor.libreH / 2) / pxH;
    vista.w = vw;
    vista.h = vh;
    vista.x = (minX + maxX) / 2 - fx * vw;
    vista.y = (minY + maxY) / 2 - fy * vh;
    anchoBase = vw;
    aplicarVista();
  }

  function clienteAMundo(clientX, clientY, offsetYPx = 0) {
    const r = svg.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    const sx = (clientX - r.left) / w;
    const sy = (clientY - offsetYPx - r.top) / h;
    return [vista.x + sx * vista.w, vista.y + sy * vista.h];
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
    aplicarVista();
  }

  function hacerZoomCentro(factor) {
    hacerZoomEn(factor, vista.x + vista.w / 2, vista.y + vista.h / 2);
  }

  function limpiarSeleccion() {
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
    ficha.hidden = true;
    ficha.replaceChildren();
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
    limpiarSeleccion();
    activoEspacio = id;
    svg.querySelector(`.pl-espacio[data-espacio="${id}"]`)?.classList.add('pl-espacio--activo');

    const area = piso.superficie(id);
    const cotas = cotasInterioresEspacio(e);
    const fuente = e.exterior ? e.techo.fuente : 'plano';
    const margen = e.exterior ? e.techo.margen : (piso.datos.fuentes.plano?.margen ?? 0.04);

    const cab = document.createElement('div');
    cab.className = 'pl-ficha-cab';
    const titWrap = document.createElement('div');
    const h3 = document.createElement('h3');
    h3.className = 'pl-ficha-titulo';
    h3.textContent = e.nombre;
    titWrap.append(h3);

    const btnCerrar = document.createElement('button');
    btnCerrar.type = 'button';
    btnCerrar.className = 'pl-ficha-cerrar';
    btnCerrar.setAttribute('aria-label', t('cerrar'));
    btnCerrar.textContent = '×';
    btnCerrar.addEventListener('click', limpiarSeleccion);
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
    ponerDato(t('ficha.dimensiones'), `${num(cotas.ancho, 2)} × ${num(cotas.largo, 2)} m`);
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
    margenTxt.textContent = t('ficha.margen', { cm: Math.round(margen * 100) });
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

    alTocarEspacio?.(id);
  }

  function mostrarFichaMuro(idMuro) {
    const m = piso.muro.get(idMuro);
    if (!m) return;
    limpiarSeleccion();
    activoMuro = idMuro;
    for (const el of svg.querySelectorAll(`.pl-muro[data-muro="${idMuro}"]`)) {
      el.classList.add('pl-muro--activo');
    }

    const grosor = Math.min(m.caja[2] - m.caja[0], m.caja[3] - m.caja[1]);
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
    btnCerrar.addEventListener('click', limpiarSeleccion);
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
    margenTxt.textContent = t('ficha.margen', { cm: Math.round(margen * 100) });
    fiab.append(margenTxt);

    ficha.append(cab, dl, explica, fiab);
    ficha.hidden = false;
  }

  function ajustarAIman(mundoX, mundoY, esTactil) {
    const { w: pxW } = tamanoContenedor();
    const radioMundo = ((esTactil ? 24 : 15) * vista.w) / pxW;
    let mejor = null, mejorD = radioMundo;
    for (const q of imanes) {
      const d = Math.hypot(q.p[0] - mundoX, q.p[1] - mundoY);
      if (d < mejorD) { mejorD = d; mejor = q; }
    }
    if (mejor) return { p: [mejor.p[0], mejor.p[1], 0], iman: true, fuente: mejor.fuente };
    return { p: [mundoX, mundoY, 0], iman: false, fuente: null };
  }

  function crearEtiquetaMedida(x, y, res) {
    const fuenteCls = res.fuente === 'tabla' ? 'plano' : res.fuente;
    const cx = u(x), cy = u(y);
    const g = elSvg('g', {
      class: `pl-medida-etiqueta pl-medida--${fuenteCls}`,
      'data-cx': cx,
      'data-cy': cy,
    });
    const textoDist = `${num(res.metros, 2)} m`;
    const textoMeta = `±${Math.round(res.margen * 100)} cm · ${t(`fuente.corta.${res.fuente}`)}`;
    // Coordenadas en píxeles CSS (escaladas por 1/pxPorU en aplicarVista para mantener >= 11 px)
    const ancho = Math.max(textoDist.length * 8.4, textoMeta.length * 6.8) + 18;
    const alto = 36;
    g.append(elSvg('rect', {
      x: f(-ancho / 2), y: f(-alto - 8),
      width: f(ancho), height: f(alto), rx: 6,
      class: `pl-medida-etiqueta-caja pl-medida--${fuenteCls}`,
    }));
    g.append(elSvg('text', {
      x: 0, y: f(-alto + 6),
      class: 'pl-medida-etiqueta-dist',
      'text-anchor': 'middle',
    }, textoDist));
    g.append(elSvg('text', {
      x: 0, y: f(-15),
      class: 'pl-medida-etiqueta-meta',
      fill: `var(--${fuenteCls})`,
      'text-anchor': 'middle',
    }, textoMeta));
    return g;
  }

  function dibujarMira(dedoPt, miraRes) {
    capaMira.replaceChildren();
    if (!modoMedir) return;
    if (puntoA) {
      capaMira.append(elSvg('circle', { cx: u(puntoA[0]), cy: u(puntoA[1]), r: u(0.08), class: 'pl-mira-iman' }));
    }
    if (!miraRes) return;
    const [mx, my] = miraRes.p;
    if (dedoPt && Math.hypot(dedoPt[0] - mx, dedoPt[1] - my) > 0.05) {
      capaMira.append(elSvg('line', { x1: u(dedoPt[0]), y1: u(dedoPt[1]), x2: u(mx), y2: u(my), class: 'pl-mira-tallo' }));
    }
    if (puntoA) {
      capaMira.append(elSvg('line', { x1: u(puntoA[0]), y1: u(puntoA[1]), x2: u(mx), y2: u(my), class: 'pl-mira-linea' }));
      const dist = Math.hypot(mx - puntoA[0], my - puntoA[1]);
      if (dist > 0.05) {
        const res = piso.medir(puntoA, [mx, my, 0]);
        capaMira.append(crearEtiquetaMedida((puntoA[0] + mx) / 2, (puntoA[1] + my) / 2, res));
      }
    }
    const r = 0.14;
    if (miraRes.iman) {
      capaMira.append(elSvg('circle', { cx: u(mx), cy: u(my), r: u(0.11), class: 'pl-mira-iman' }));
    } else {
      capaMira.append(elSvg('circle', { cx: u(mx), cy: u(my), r: u(0.09), class: 'pl-mira-aro' }));
    }
    capaMira.append(
      elSvg('line', { x1: u(mx - r), y1: u(my), x2: u(mx + r), y2: u(my), class: 'pl-mira-cruz' }),
      elSvg('line', { x1: u(mx), y1: u(my - r), x2: u(mx), y2: u(my + r), class: 'pl-mira-cruz' }),
    );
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
        elSvg('line', { x1: u(ax), y1: u(ay), x2: u(bx), y2: u(by), class: `pl-medida-linea pl-medida--${fuenteCls}` }),
        elSvg('line', { x1: u(ax - nx), y1: u(ay - ny), x2: u(ax + nx), y2: u(ay + ny), class: `pl-medida-remate pl-medida--${fuenteCls}` }),
        elSvg('line', { x1: u(bx - nx), y1: u(by - ny), x2: u(bx + nx), y2: u(by + ny), class: `pl-medida-remate pl-medida--${fuenteCls}` }),
        elSvg('circle', { cx: u(ax), cy: u(ay), r: u(0.055), fill: `var(--${fuenteCls})`, class: 'pl-medida-punto' }),
        elSvg('circle', { cx: u(bx), cy: u(by), r: u(0.055), fill: `var(--${fuenteCls})`, class: 'pl-medida-punto' }),
        crearEtiquetaMedida((ax + bx) / 2, (ay + by) / 2, res),
      );
      capaMedidas.append(g);
    }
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

  function actualizarBarraMedir() {
    barraMedir.hidden = !modoMedir;
    barraMedirTexto.textContent = puntoA ? t('medir.ayudaFin') : t('medir.ayudaInicio');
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

  function alBajar(ev) {
    if (ev.button > 0) return;
    svg.setPointerCapture?.(ev.pointerId);
    punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, tipo: ev.pointerType });

    if (punteros.size === 1) {
      gesto = {
        tipo: 'arrastre',
        x0: ev.clientX,
        y0: ev.clientY,
        vx0: vista.x,
        vy0: vista.y,
        movido: false,
        pointerType: ev.pointerType,
        objetivo: ev.target,
      };
      if (modoMedir && ev.pointerType === 'touch') {
        const dedo = clienteAMundo(ev.clientX, ev.clientY, 0);
        const mira = clienteAMundo(ev.clientX, ev.clientY, OFFSET_DEDO_PX);
        ultimoPuntoMira = ajustarAIman(mira[0], mira[1], true);
        dibujarMira(dedo, ultimoPuntoMira);
      }
    } else if (punteros.size === 2) {
      const [a, b] = [...punteros.values()];
      gesto = {
        tipo: 'pellizco',
        dist0: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        mid0: [(a.x + b.x) / 2, (a.y + b.y) / 2],
        vista0: { ...vista },
      };
      capaMira.replaceChildren();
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
      if (Math.hypot(dxPx, dyPx) > 6) gesto.movido = true;

      if (modoMedir && ev.pointerType === 'touch') {
        const dedo = clienteAMundo(ev.clientX, ev.clientY, 0);
        const mira = clienteAMundo(ev.clientX, ev.clientY, OFFSET_DEDO_PX);
        ultimoPuntoMira = ajustarAIman(mira[0], mira[1], true);
        dibujarMira(dedo, ultimoPuntoMira);
        return;
      }

      if (gesto.movido) {
        const { w: pxW, h: pxH } = tamanoContenedor();
        vista.x = gesto.vx0 - (dxPx / pxW) * vista.w;
        vista.y = gesto.vy0 - (dyPx / pxH) * vista.h;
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
      aplicarVista();
    }
  }

  function confirmarPuntoMedida(ev) {
    const esTactil = ev.pointerType === 'touch';
    const offset = esTactil ? OFFSET_DEDO_PX : 0;
    const m = clienteAMundo(ev.clientX, ev.clientY, offset);
    const res = ajustarAIman(m[0], m[1], esTactil);
    if (!puntoA) {
      puntoA = res.p;
      actualizarBarraMedir();
      dibujarMira(null, res);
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
    const fueUnSoloPuntero = punteros.size === 1 && gesto?.tipo === 'arrastre';
    punteros.delete(ev.pointerId);

    if (fueUnSoloPuntero) {
      if (modoMedir) {
        if (ev.pointerType === 'touch' || !gesto.movido) {
          confirmarPuntoMedida(ev);
        }
      } else if (!gesto.movido) {
        const ahora = Date.now();
        const doble = ahora - ultimoToque.tiempo < 320 && Math.hypot(ev.clientX - ultimoToque.x, ev.clientY - ultimoToque.y) < 36;
        ultimoToque = { tiempo: doble ? 0 : ahora, x: ev.clientX, y: ev.clientY };

        if (doble) {
          if (anchoBase / vista.w > 2.2) {
            ajustar();
          } else {
            const [mx, my] = clienteAMundo(ev.clientX, ev.clientY, 0);
            hacerZoomEn(1.85, mx, my);
          }
        } else {
          const obj = gesto.objetivo;
          const idMuro = obj?.getAttribute?.('data-muro');
          const idEspacio = obj?.getAttribute?.('data-espacio');
          if (idMuro) mostrarFichaMuro(idMuro);
          else if (idEspacio) mostrarFichaEspacio(idEspacio);
          else limpiarSeleccion();
        }
      }
    }
    if (punteros.size === 0) gesto = null;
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
  svg.addEventListener('pointercancel', alSubir);
  svg.addEventListener('wheel', alRueda, { passive: false });

  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => aplicarVista());
    ro.observe(raiz);
  }

  ajustar();

  return {
    ponerMuebles(bool) {
      capaMuebles.style.display = bool ? '' : 'none';
    },
    ponerMedidas(medidas) {
      medidasActuales = Array.isArray(medidas) ? medidas : [];
      renderMedidas();
    },
    ponerPosicion(pos) {
      posicionActual = pos ?? null;
      renderPosicion();
    },
    midiendo(bool) {
      const cambio = modoMedir !== Boolean(bool);
      modoMedir = Boolean(bool);
      puntoA = null;
      ultimoPuntoMira = null;
      raiz.classList.toggle('pl-raiz--midiendo', modoMedir);
      if (modoMedir) limpiarSeleccion();
      actualizarBarraMedir();
      dibujarMira(null, null);
      if (cambio && Math.abs(vista.w - anchoBase) / Math.max(0.1, anchoBase) < 0.08) {
        ajustar();
      }
    },
    ajustar,
    destruir() {
      ro?.disconnect();
      svg.removeEventListener('pointerdown', alBajar);
      svg.removeEventListener('pointermove', alMover);
      svg.removeEventListener('pointerup', alSubir);
      svg.removeEventListener('pointercancel', alSubir);
      svg.removeEventListener('wheel', alRueda);
      raiz.remove();
    },
  };
}
