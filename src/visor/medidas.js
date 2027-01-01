import { num, planta } from '../nucleo/piso.js';
import { atraviesa, limitar } from './geometria.js';
import { enVivienda, medirLuz } from '../plano/luces.js';
import { $, t, describir, boton, identificador } from './interfaz.js';

export function crearMedidas(piso,camara,plano,avisar,repintar) {
  let errorBorrador=false;
  let lista = [], historial = [], inicio, ensayo, visible;
  const eje = () => $('direccion').value;
  const vertical = $('direccion').querySelector('[value=vertical]');
  let apartada; // en el plano no hay alturas: «Vertical» espera a volver al 3D
  const pasos = ['pasoAncho','pasoFondo'];
  for (const id of pasos) $('direccion').add(new Option(t(id), id));
  const paredes = () => ['ancho','fondo', ...pasos].includes(eje());
  const m = { activa:false, activar, tocar, previsualizar, dibujar, panel, entre:paredes, paredPlano,
    get lista(){return lista;}, reemplazar, guardar, cancelar, desdePlano };
  function actualizar() {
    $('deshacer').disabled = !historial.length && !inicio;
    $('lectura').innerHTML = visible ? describir(piso,visible,enPlano()) : t(paredes()?'pared':inicio?'segundo':'primero');
    if (!visible && !paredes() && !enPlano()) $('lectura').innerHTML += '<small>'+t('precision')+'</small>';
    repintar();
  }
  const enPlano = () => !$('plano2d').hidden;
  function paredPlano(p) {
    tocar(p && [...p.slice(0,2),0]);
  }
  function cancelar() {
    ensayo = inicio = visible = null;
    $('mira').hidden = true;
    plano.midiendo(false);
    plano.entreParedes(m.activa && paredes());
    if (m.activa && !paredes()) plano.midiendo(true);
    actualizar();
  }
  function activar(si) {
    m.activa = si;
    $('medir').setAttribute('aria-pressed',String(si));
    $('lectura').hidden = $('instrumento').hidden = !si;
    cancelar();
  }
  function reemplazar(nueva) {
    errorBorrador=false;
    lista = nueva.map(v=>({...v})); historial = [];
    cancelar(); plano.ponerMedidas(lista);
  }
  function persistir() {
    try { m.alCambiar?.(lista); errorBorrador=false; }
    catch {
      errorBorrador=true;
      avisar('sinBorrador');
    }
  }
  function cambiar(nueva) {
    historial.push(lista); if (historial.length>50) historial.shift();
    lista = nueva; plano.ponerMedidas(lista); persistir(); actualizar();
  }
  function guardar(a,b) {
    const r = piso.medir(a,b);
    if (r.metros<.001) { avisar('noMedible'); return; }
    inicio = ensayo = null;
    visible = {id:identificador(),a,b,nota:''};
    cambiar([...lista,visible]);
    return r;
  }
  function bloquear(a,b) {
    if (eje()==='horizontal') return [b[0],b[1],a[2]];
    if (eje()==='vertical') return [a[0],a[1],b[2]];
    return b;
  }
  function desdePlano(a,b) {
    if (!a) { avisar('noMedible'); return; }
    if (eje()==='horizontal') b=[b[0],a[1],0];
    if (!enVivienda(piso,b)) { avisar('noMedible'); return; }
    guardar(a,b);
  }
  function tocar(p) {
    ensayo=null; $('mira').hidden=true;
    if (!p) { avisar('noMedible'); repintar(); return; }
    if (paredes()) {
      const par = medirLuz(piso, p, ['ancho','pasoAncho'].includes(eje()) ? 0 : 1, pasos.includes(eje()), plano.muebles);
      if (par) guardar(...par);
      else avisar(pasos.includes(eje())?'sinPaso':'sinPared');
    } else if (inicio) guardar(inicio,bloquear(inicio,p));
    else { inicio=p; visible=null; actualizar(); }
  }
  function previsualizar(p,x,y) {
    ensayo = p && inicio ? bloquear(inicio,p) : p;
    const q = ensayo && camara.proyectar(ensayo);
    $('mira').hidden=false;
    $('mira').style.transform='translate('+(q?.[0]??x)+'px,'+(q?.[1]??y)+'px)';
    repintar();
  }
  function segunVista() {
    if (vertical.disabled===enPlano()) return;
    vertical.hidden=vertical.disabled=enPlano();
    if (enPlano() && eje()==='vertical') { apartada=true; $('direccion').value='libre'; }
    else if (apartada) { apartada=false; $('direccion').value='vertical'; }
  }
  // Tramos de la línea que no quedan detrás de un mueble. null si se ve entera.
  function aLaVista(a,b) {
    const {x,y,z}=camara.c.position, ojo=[x,z,y], n=32;
    const opacos=[...piso.datos.equipamiento.filter(o=>!['mampara','barandilla'].includes(o.tipo)),...plano.muebles?piso.datos.muebles:[]]
      .filter(o=>o.z[1]-Math.max(0,o.z[0])>.05).map(o=>({poligono:planta(o),z:o.z}));
    let tapado=false, seguido=false, d='';
    for (let i=0;i<=n;i++) {
      const p=a.map((v,k)=>v+(b[k]-v)*i/n), l=Math.hypot(...p.map((v,k)=>v-ojo[k]));
      const cerca=p.map((v,k)=>v+(ojo[k]-v)*Math.min(1,.04/l));
      const oculto=opacos.some(o=>atraviesa(o,ojo,cerca)), q=!oculto && camara.proyectar(p);
      tapado||=oculto;
      if (q) d+=(seguido?'L':'M')+q.join(' ');
      seguido=!!q;
    }
    return tapado ? d : null;
  }
  function dibujar() {
    segunVista();
    const svg = $('trazos'), cota = $('cota');
    svg.style.display='none'; cota.hidden=true;
    if (!m.activa || enPlano()) return;
    const a = inicio ?? ensayo ?? visible?.a, b = inicio ? ensayo : ensayo ? null : visible?.b;
    const u = a && camara.proyectar(a), v = b && camara.proyectar(b);
    if (visible && !ensayo) {
      const sinLinea=!u || !v;
      if (!!$('lectura').querySelector('strong')!==sinLinea) $('lectura').innerHTML=describir(piso,visible,sinLinea);
    }
    if (!u && !v) return;
    svg.style.display='block';
    const [linea,ca,cb,visto] = svg.children;
    const d=a && b && aLaVista(a,b);
    linea.classList.toggle('tapada',!!d);
    visto.setAttribute('d',d||'');
    for (const [q,n,i] of [[u,ca,1],[v,cb,2]]) {
      n.style.display=q?'':'none';
      if (q) { n.setAttribute('cx',q[0]); n.setAttribute('cy',q[1]); }
      const extremo=q ?? (b && (i===1?camara.recortar(b,a):camara.recortar(a,b)));
      if (!extremo) { linea.style.display='none'; return; }
      linea.setAttribute('x'+i,extremo[0]); linea.setAttribute('y'+i,extremo[1]);
    }
    linea.style.display='';
    if (!u || !v) return;
    cota.textContent=num(piso.medir(a,b).metros)+' m';
    cota.hidden=false;
    const x = limitar((u[0]+v[0])/2,cota.offsetWidth/2+5,innerWidth-cota.offsetWidth/2-5);
    const y = (u[1]+v[1])/2-12;
    const techo = Math.max($('instrumento').getBoundingClientRect().bottom,$('aviso').getBoundingClientRect().bottom);
    const ficha=$('lectura').getBoundingClientRect();
    const suelo=x+cota.offsetWidth/2<ficha.left ? $('pie').querySelector('nav').getBoundingClientRect().top : ficha.top;
    cota.style.left=x+'px'; cota.style.top=limitar(y,techo+cota.offsetHeight+3,suelo-4)+'px';
  }
  function deshacer() {
    if (inicio) cancelar();
    else if (historial.length) {
      lista=historial.pop(); visible=lista.at(-1); plano.ponerMedidas(lista); persistir(); actualizar();
    }
  }
  function panel(el,borrador) {
    el.replaceChildren();
    const undo = boton(t('deshacer'),'deshacer',()=>{deshacer(); panel(el,borrador);});
    undo.disabled = !historial.length && !inicio;
    el.append(undo);
    if ((lista.length || errorBorrador) && borrador) {
      const texto=document.createElement('p');
      texto.textContent=t(errorBorrador?'sinBorrador':'borrador');
      texto.role='status';
      el.append(texto);
      if (lista.length) el.append(boton(t('vaciar'),'borrar',()=>{
        cancelar(); cambiar([]); panel(el,borrador);
      }));
    }
    if (!lista.length) el.append(t('vacio'));
    for (const medida of [...lista].reverse()) {
      const fila = document.createElement('article');
      fila.innerHTML=describir(piso,medida);
      const nota = document.createElement('input');
      nota.placeholder=t('nota'); nota.setAttribute('aria-label',t('nota')); nota.value=medida.nota;
      nota.maxLength=160;
      nota.oninput=()=>{
        medida.nota=nota.value; persistir();
        if (borrador) el.querySelector('[role=status]').textContent=t(errorBorrador?'sinBorrador':'borrador');
      };
      const quitar=boton('','borrar',()=>{
        if (visible===medida) visible=null;
        cambiar(lista.filter(q=>q!==medida)); panel(el,borrador);
      });
      quitar.setAttribute('aria-label',t('borrar'));
      fila.append(nota,quitar); el.append(fila);
    }
  }
  $('deshacer').onclick=deshacer;
  $('direccion').onchange=()=>{ apartada=false; cancelar(); };
  return m;
}
