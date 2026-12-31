import { $ } from './interfaz.js';
import { distancia } from './geometria.js';

export function controles({visita:v,camara,medidas,repintar,irA,entrarPunto,normalizar,quitarConsejo}) {
  const dedos = new Map(), lienzo = $('vista');
  const posicion = e=>[e.clientX,e.clientY];
  let inicio, movido, mantener, afinando, pan, etiqueta, instante;
  function muestra(p) {
    const [x,y]=p;
    const q = camara.tocar(x,y,true);
    medidas.previsualizar(q,x,y);
    return q;
  }
  function cancelar() {
    clearTimeout(mantener);
    dedos.clear(); afinando=false;
    $('mira').hidden=true;
  }
  const rotulos=$('rotulos');
  // La captura envía también los movimientos iniciados sobre una etiqueta al lienzo.
  // El clic de teclado o lector de pantalla sigue llegando al botón.
  rotulos.addEventListener('click',e=>{ if (e.detail) e.stopPropagation(); },true);
  lienzo.oncontextmenu=rotulos.oncontextmenu=e=>e.preventDefault();
  lienzo.onpointerdown=rotulos.onpointerdown=e=>{
    quitarConsejo(); if (!medidas.activa) normalizar();
    if (v.modo==='recorrido') { irA('paseo'); return; }
    lienzo.setPointerCapture(e.pointerId);
    const p = posicion(e);
    dedos.set(e.pointerId,p);
    if (dedos.size>1) { movido=true; clearTimeout(mantener); return; }
    etiqueta=e.target.closest('#rotulos button');
    instante=e.timeStamp;
    inicio=p; movido=false; pan=e.button===2 || e.shiftKey;
    if (medidas.activa) mantener=setTimeout(()=>{
      afinando=true;
      muestra([p[0],p[1]-52]);
    },280);
    else if (!v.teclas.size && v.palanca.every(x=>!x)) v.parar();
  };
  lienzo.onpointermove=e=>{
    const antes=dedos.get(e.pointerId);
    if (!antes) return;
    const p=posicion(e);
    if (distancia(p,inicio)>5) { movido=true; clearTimeout(mantener); }
    if (dedos.size===2 && v.modo==='maqueta') {
      const otro = [...dedos.values()].find(q=>q!==antes);
      camara.zoom(distancia(p,otro)/Math.max(1,distancia(antes,otro)));
      camara.arrastrar((p[0]-antes[0])/2,(p[1]-antes[1])/2,true);
    } else if (afinando) muestra([p[0],p[1]-52]);
    else if (movido) { normalizar(); camara.arrastrar(p[0]-antes[0],p[1]-antes[1],pan); }
    dedos.set(e.pointerId,p); repintar();
  };
  lienzo.onpointerup=e=>{
    if (!dedos.delete(e.pointerId) || dedos.size) return;
    if (etiqueta) {
      if (!movido && !pan && e.timeStamp-instante<450 && distancia(inicio,posicion(e))<=5) etiqueta.click();
    } else if ((!movido || afinando) && !pan) {
      const p=camara.tocar(e.clientX,e.clientY-(afinando?52:0),medidas.activa);
      if (medidas.activa) medidas.tocar(p);
      else if (p) {
        if (v.modo==='maqueta') entrarPunto(p);
        else v.andar(p);
      }
    }
    cancelar(); repintar();
  };
  lienzo.onpointercancel=cancelar;
  lienzo.onwheel=rotulos.onwheel=e=>{
    if (v.modo!=='maqueta') return;
    e.preventDefault(); camara.zoom(Math.exp(-e.deltaY*.0015)); repintar();
  };
  const palanca=$('palanca'), pomo=palanca.firstElementChild;
  function mover(e) {
    if (!palanca.hasPointerCapture(e.pointerId)) return;
    const rect=palanca.getBoundingClientRect();
    const x=e.clientX-rect.x-rect.width/2, y=e.clientY-rect.y-rect.height/2;
    const radio=rect.width*.31, d=Math.max(Math.hypot(x,y),radio);
    v.palanca=[x/d,-y/d]; pomo.style.transform='translate('+x/d*radio+'px,'+y/d*radio+'px)';
    repintar();
  }
  palanca.onpointerdown=e=>{
    quitarConsejo(); normalizar(); v.parar(); palanca.setPointerCapture(e.pointerId); mover(e);
  };
  palanca.onpointermove=mover;
  palanca.onlostpointercapture=()=>{ v.palanca=[0,0]; pomo.style.transform=''; repintar(); };
  window.addEventListener('keydown',e=>{
    if ($('panel').open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key==='Escape') {
      const cerrar=$('plano2d').querySelector('.pl-ficha:not([hidden]) .pl-ficha-cerrar');
      if (v.modo==='plano' && cerrar) {
        cerrar.click(); $('lugar').focus(); return;
      }
      if (!$('aviso').hidden && $('aviso').getAttribute('aria-expanded')==='true' && e.target.closest('#aviso')) {
        $('aviso').click(); return;
      }
      v.parar();
      if (medidas.activa) { $('medir').click(); $('medir').focus(); }
      if (v.modo==='recorrido') { irA('paseo'); $('paseo').focus(); }
      return;
    }
    if (e.target.closest('input,textarea,select')) return;
    if (!['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) return;
    if (v.modo==='recorrido') irA('paseo');
    if (v.modo!=='paseo') return;
    normalizar(); quitarConsejo(); e.preventDefault();
    if (!v.teclas.size) v.parar();
    v.teclas.add(e.code); repintar();
  });
  window.addEventListener('keyup',e=>v.teclas.delete(e.code));
  window.addEventListener('blur',()=>{
    cancelar(); v.teclas.clear(); v.palanca=[0,0]; pomo.style.transform='';
    if (v.modo==='recorrido') v.pausa=true;
    repintar();
  });
}
