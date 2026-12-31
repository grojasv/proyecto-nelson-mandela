import { limites, ajustar } from '../geometria.js';
import { num } from '../../nucleo/piso.js';
export function crearPlano(el, piso, acciones) {
  const {x0,y0,ancho,alto} = limites(piso.datos.espacios.flatMap(e=>e.poligono));
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox',[x0-.5,y0-.5,ancho+1,alto+1].join(' '));
  svg.style.cssText='width:100%;height:100%;display:block';
  el.append(svg);
  let medidas = [], muebles = true, midiendo = false, a;
  function pintar() {
    svg.replaceChildren();
    function poner(tipo,attrs,texto='') {
      const n = document.createElementNS(svg.namespaceURI,tipo);
      for (const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
      n.textContent=texto; svg.append(n);
    }
    const rect = ({caja:[x,y,x1,y1]},fill) => poner('rect',{x,y,width:x1-x,height:y1-y,fill});
    for (const s of piso.solidos) if (!s.z[0]) rect(s,'var(--tinta)');
    for (const f of piso.datos.equipamiento) rect(f,'var(--linea)');
    if (muebles) for (const f of piso.datos.muebles) if (f.tipo!=='alfombra') rect(f,'var(--acento-suave)');
    const punto = ([cx,cy]) => poner('circle',{cx,cy,r:.08,fill:'var(--acento)'});
    for (const {a,b} of medidas) {
      const m = piso.medir(a,b);
      poner('line',{x1:a[0],x2:b[0],y1:a[1],y2:b[1],stroke:'var(--acento)','stroke-width':.04});
      punto(a); punto(b);
      poner('text',{x:(a[0]+b[0])/2,y:(a[1]+b[1])/2-.14,'text-anchor':'middle','font-size':.25,fill:'var(--'+m.fuente+')'},
        num(m.metros)+' m ±'+Math.ceil(m.margen*100)+' cm · '+piso.datos.fuentes[m.fuente].nombre);
    }
    if (a) punto(a);
  }
  svg.onclick = ev => {
    const {x,y}=new DOMPoint(ev.clientX,ev.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const p = ajustar(piso,[x,y,0],.1);
    if (!midiendo) { const e=piso.espacioEn(x,y); if(e) acciones.alTocarEspacio(e.id,[x,y]); }
    else if (!a) a=p;
    else { acciones.alMedir(a,p); a=null; }
    pintar();
  };
  pintar();
  return {ponerMuebles(v){muebles=v;pintar();},ponerMedidas(v){medidas=v;pintar();},midiendo(v){midiendo=v;a=null;pintar();},
    ajustar:pintar,ponerPosicion(){},destruir(){svg.remove();}};
}
