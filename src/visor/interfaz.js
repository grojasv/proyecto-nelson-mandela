import { textos } from '../i18n/index.js';
import { num, cmMargen, aLocal, aPlano, alBorde } from '../nucleo/piso.js';
export const t = textos('visor');
export const identificador = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
export const $ = id => document.getElementById(id);
export const modos = ['paseo','maqueta','plano','recorrido'];
const trazos = {
  ubicacion:'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  abajo:'m6 9 6 6 6-6', derecha:'m9 6 6 6-6 6', anterior:'m15 6-6 6 6 6', siguiente:'m9 6 6 6-6 6',
  paseo:'M15 4a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0ZM5 13l1-4 5-2 4 5 4 1M12 8l-2 6 5 3 1 5M10 14l-2 5-4 2',
  maqueta:'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10M8 5l9 5',
  plano:'M3 3h18v18H3zM10 3v6m0 4v8m0-7h4m4 0h3M3 11h3',
  recorrido:'M9 7l8 5-8 5zM22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  muebles:'M5 11V7q0-2 2-2h10q2 0 2 2v4M2 13a2 2 0 0 1 4 0v1h12v-1a2 2 0 0 1 4 0v5H2ZM5 18v2m14-2v2',
  medir:'M2 16 16 2l6 6L8 22ZM6 12l2 2m1-5 3 3m0-6 2 2',
  cerrar:'M5 5l14 14M19 5 5 19', menu:'M3 6h18M3 12h18M3 18h18',
  medidas:'M4 5h1m4 0h11M4 12h1m4 0h11M4 19h1m4 0h11',
  superficies:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M8 8h8v8H8z',
  propuestas:'M3 6h7l2 2h9v12H3zM3 6V4h7l2 2h8v2',
  exportar:'M12 3v13m-5-5 5 5 5-5M4 15v5h16v-5',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 11v6M12 7v.2',
  casas:'M3 11l9-7 9 7M6 9v11h12V9M10 20v-6h4v6',
  ayuda:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.2',
  pausa:'M8 5v14m8-14v14', continuar:'M6 4l13 8-13 8z', repetir:'M4 10a8 8 0 1 1 2 8M4 4v6h6',
  deshacer:'M8 4 3 9l5 5M4 9h10a6 6 0 0 1 0 12h-2', borrar:'M4 6h16M9 6V3h6v3m3 0-1 15H7L6 6m4 4v7m4-7v7',
  centrar:'M2 9V3h6m8 0h6v6m0 6v6h-6m-8 0H2v-6M9 12h6m-3-3v6',
  mostrar:'M2 4h13l7 8-7 8H2ZM8 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z',
  mini:'M2 5l7-2 6 2 7-2v16l-7 2-6-2-7 2zM9 3v16m6-14v16',
};
export const icono = id => '<svg aria-hidden="true" class="icono" viewBox="0 0 24 24"><path d="'+trazos[id]+'"/></svg>';
const btn = (id,ico=id,nombre=id) => '<button id="'+id+'" aria-label="'+t(nombre)+'" title="'+t(nombre)+'">'+icono(ico)+'</button>';
export const boton = (nombre,ico,accion) => {
  const b = document.createElement('button');
  if (ico) b.innerHTML = icono(ico);
  b.append(nombre); b.onclick = accion;
  return b;
};
export function montarUI(datos,limpio) {
  document.body.classList.toggle('limpio',limpio);
  document.body.insertAdjacentHTML('beforeend',`
    <main id="visor">
      <canvas id="vista" tabindex="0" aria-label="${t('camara')}"></canvas>
      <div id="plano2d" hidden></div>
      <div id="rotulos"></div>
      <svg id="trazos" aria-hidden="true"><line/><circle r="5"/><circle r="5"/><path/></svg>
      <div id="cota" hidden></div><div id="mira" hidden></div>
    </main>
    <div id="interfaz">
      <header>
        <button id="lugar" class="papel" aria-haspopup="dialog">${icono('ubicacion')}<span></span>${icono('abajo')}</button>
        <div class="papel grupo">
          <button id="muebles" aria-pressed="true" aria-label="${t('muebles')}">${icono('muebles')}<span>${t('muebles')}</span></button>
          <button id="medir" aria-pressed="false">${icono('medir')}${t('medir')}</button>
          ${btn('menu')}
        </div>
      </header>
      <section id="mini" class="papel" aria-label="${t('mini')}">${btn('plegar','mini')}<div></div></section>
      <div id="ajustes" class="papel grupo" hidden>${btn('centrar')}${btn('etiquetas','mostrar','ocultar')}</div>
      <div id="instrumento" class="papel grupo" hidden>
        <select id="direccion" aria-label="${t('bloqueo')}">${['libre','horizontal','vertical','ancho','fondo'].map(id=>'<option value="'+id+'">'+t(id)+'</option>').join('')}</select>
        ${btn('deshacer')}${btn('lista','medidas','medidas')}
      </div>
      <div id="palanca" aria-label="${t('andar')}" role="group"><div></div></div>
      <button id="aviso" aria-expanded="false" hidden><span></span></button>
      <div id="pie">
        <div id="sin3d" class="papel" role="status" hidden><span></span><button id="reintentar" hidden>${t('reintentar')}</button></div>
        <div id="cargandoMuebles" class="papel" role="status" hidden></div>
        <aside id="consejo" class="papel" hidden><span></span>${btn('entendido','cerrar','cerrar')}</aside>
        <section id="guia" class="papel" hidden>
          <div><small class="cifra"></small><span aria-live="polite"></span></div>
          <div>${btn('anterior')}${btn('pausa')}${btn('siguiente')}</div>
        </section>
        <output id="lectura" class="papel" hidden></output>
        <div id="barra">
          <div id="version" hidden>
            <div id="variantes" class="papel grupo" role="group" aria-label="${t('version')}"></div>
            <div id="posiciones" class="papel grupo" role="group" hidden></div>
            <button id="cambia" class="papel" aria-haspopup="dialog" aria-label="${t('cambia')}" title="${t('cambia')}" hidden>${icono('info')}<span>${t('cambia')}</span></button>
          </div>
          <nav class="papel" aria-label="${t('modos')}">${modos.map(m=>'<button id="'+m+'">'+icono(m)+t(m)+'</button>').join('')}</nav>
        </div>
      </div>
      <div id="mensaje" role="status" hidden></div>
    </div>
    <dialog id="panel" aria-labelledby="titulo">
      <div class="cabecera"><h1 id="titulo"></h1>${btn('cerrar')}</div>
      <div id="contenido"></div><div id="propuestas" hidden></div>
    </dialog>
    <div id="carga" role="status"><strong></strong><span>${t('cargar')}</span><progress max="1" value=".03"></progress></div>
  `);
  $('carga').querySelector('strong').textContent=datos.proyecto.nombre;
  $('consejo').querySelector('span').textContent=t(matchMedia('(pointer:coarse)').matches?'tactil':'teclado');
  let reloj;
  return function avisar(clave) {
    $('mensaje').textContent=t(clave);
    $('mensaje').hidden=false;
    clearTimeout(reloj); reloj=setTimeout(()=>$('mensaje').hidden=true,3200);
  };
}

/** Dice una vez por visita, aunque se recargue o se entre por otro enlace, que la calle es una recreación. */
export function crearAviso(frase) {
  const b=$('aviso');
  const clave='visor-exterior-'+location.pathname;
  let visto=false, reloj;
  try { visto=!!sessionStorage.getItem(clave); } catch { /* sin memoria, una vez por carga */ }
  function ver() {
    visto=true;
    try { sessionStorage.setItem(clave,'1'); } catch { /* da igual */ }
  }
  function expandir(si) {
    clearTimeout(reloj);
    b.setAttribute('aria-expanded',String(si));
    b.firstElementChild.textContent=si?frase:t('exterior');
  }
  b.onclick=()=>expandir(b.getAttribute('aria-expanded')!=='true');
  return {
    mostrar(visible) {
      if (b.hidden!==visible) return;
      b.hidden=!visible;
      expandir(visible && !visto);
      if (visible && !visto) {
        ver();
        reloj=setTimeout(()=>expandir(false),4500);
      }
    },
    /** Al cambiar de versión se mira el piso, no la calle: se queda plegado. */
    plegar() { ver(); expandir(false); }
  };
}

export function describir(piso,m,conTotal=true) {
  const r = piso.medir(m.a,m.b);
  const componentes=[];
  if (num(r.horizontal)!==num(r.metros) && num(r.horizontal)!==num(0)) componentes.push(t('enPlanta',{h:num(r.horizontal)}));
  if (num(r.vertical)!==num(0)) componentes.push(t('altura',{v:num(r.vertical)}));
  // Solo rotular un cerramiento cuando la medida llega perpendicular a su cara.
  for (const [i,{id}] of r.extremos.entries()) {
    const h=piso.hueco.get(id);
    if (!h || !['balconera','ventana'].includes(h.tipo)) continue;
    const [x,y,u,v]=h.caja, eje=u-x>v-y?1:0;
    const [a,b]=i===0?[m.a,m.b]:[m.b,m.a];
    const A=aLocal(h,a), B=aLocal(h,b);
    if (Math.abs(A[1-eje]-B[1-eje])>1e-6 || Math.abs(A[eje]-B[eje])<1e-6 || a[2]!==b[2]) continue;
    componentes.push(t(h.tipo));
    B[eje]+=Math.sign(A[eje]-B[eje])*.001;
    const sala=piso.espacioEn(...aPlano(h,B));
    const enPared=piso.solidos.some(({poligono,z})=>b[2]>=z[0] && b[2]<=z[1] && alBorde(poligono,...b).d<1e-6);
    if (enPared && sala && !h.une.includes(sala.id)) {
      componentes.push(t('paredDe',{nombre:sala.nombre}));
    }
  }
  return (conTotal?'<strong class="cifra">'+num(r.metros)+' m</strong> ':'')+'<b class="'+r.fuente+'">'+
    t('margen',{cm:cmMargen(r.margen)})+' · '+piso.datos.fuentes[r.fuente].nombre+
    '</b>'+(componentes.length?'<small>'+componentes.join(' · ')+'</small>':'')+
    (r.fuente==='supuesto'?'<small class="supuesto">'+t('verificar')+'</small>':'');
}
