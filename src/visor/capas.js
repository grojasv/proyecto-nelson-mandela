import { centroInterior, limites } from './geometria.js';
import { num, dentroPoligono } from '../nucleo/piso.js';
import { $, boton, t } from './interfaz.js';

const ALTO=1.5; // a media altura: el suelo queda tapado por la pared de delante y el rótulo parecería de la estancia vecina

export function capas(piso,camara,entrar) {
  const {espacios,recorrido} = piso.datos;
  const estancias = espacios.filter(e=>!e.parteDe);
  const caja = limites(espacios.flatMap(e=>e.poligono));
  const movil=matchMedia('(max-width:740px), (max-height:500px)');
  const compactas=()=>movil.matches && camara.aumento<1.4;
  let elegida;
  const etiquetas = estancias.map(e=>{
    const centro = centroInterior(e);
    const p = piso.espacioEn(...centro)?.id===e.id ? centro : recorrido.find(s=>s.espacio===e.id)?.en ?? centro;
    const b = boton('',null,()=>{
      if (compactas() && elegida!==b) {
        elegida=b; rotular();
      } else {
        elegida=null; entrar(e);
      }
    });
    const placa=document.createElement('span'), nombre=document.createElement('span');
    const s = document.createElement('span');
    s.className='cifra'; s.textContent=num(piso.superficie(e.id))+' m²';
    placa.append(nombre,s); b.append(placa);
    const clave='corto.'+e.nombre, nombreMaqueta=e.nombre.replace(/ \(.*\)$/,''), corto=t(clave)===clave?nombreMaqueta:t(clave); // «(del principal)» sobra: se ve dónde está
    b.title=e.nombre;
    $('rotulos').append(b);
    return {p:[...p,ALTO],b,nombre,corto,largo:nombreMaqueta,s,contorno:e.poligono.map(q=>[...q,ALTO])};
  });
  const mini = $('mini').querySelector('div');
  let puntero, zonas, salas;
  function renovar() {
  salas = piso.datos.espacios;
  mini.innerHTML = `<svg viewBox="${[caja.x0-.5,caja.y0-.5,caja.ancho+1,caja.alto+1].join(' ')}" aria-hidden="true">
    ${salas.map(e=>'<polygon class="zona" points="'+e.poligono.join(' ')+'"/>').join('')}
    ${piso.solidos.filter(s=>s.z[0]===0).map(({poligono})=>'<polygon style="fill:var(--tinta);stroke:var(--tinta);stroke-width:.055" points="'+poligono.join(' ')+'"/>').join('')}
    <g><path d="M0 0 -1.2 -1.9Q0 -2.6 1.2 -1.9Z"/><circle r=".35"/></g>
  </svg>`;
  puntero = mini.querySelector('g'); zonas = mini.querySelectorAll('.zona');
  }
  renovar();
  function situar(p,rumbo,e) {
    puntero.setAttribute('transform','translate('+p.join(' ')+') rotate('+rumbo*180/Math.PI+')');
    zonas.forEach((n,i)=>n.classList.toggle('actual',salas[i]===e));
  }
  function rotular() {
    const pocaInfo=compactas();
    for (const {b,nombre,corto,largo,s} of etiquetas) {
      const texto=movil.matches?corto:largo;
      if (nombre.textContent!==texto) nombre.textContent=texto;
      const ocultar=pocaInfo && elegida!==b;
      if (s.hidden!==ocultar) s.hidden=ocultar;
      const etiqueta=ocultar?b.title:t('entrarEstancia',{nombre:b.title})+' · '+s.textContent;
      if (b.getAttribute('aria-label')!==etiqueta) b.setAttribute('aria-label',etiqueta);
    }
    const arriba=$('lugar').getBoundingClientRect().bottom+3, abajo=$('pie').getBoundingClientRect().top-1;
    const rects=[$('ajustes').getBoundingClientRect()];
    const visibles = etiquetas.map(({p,b,contorno})=>({q:camara.proyectar(p),b,w:b.offsetWidth,h:b.offsetHeight,zona:contorno.map(camara.proyectar)}));
    visibles.sort((a,b)=>(a.q?.[1]??Infinity)-(b.q?.[1]??Infinity));
    for (const {q,b,w,h,zona} of visibles) {
      let lugar;
      if (q && q[0]>0 && q[0]<innerWidth && q[1]>0 && q[1]<innerHeight) {
        const [cx,cy]=q;
        const x0=Math.max(5,Math.min(innerWidth-w-5,cx-w/2));
        const y0=Math.max(arriba,Math.min(abajo-h,cy-h/2));
        // Buscar el hueco más cercano al centro, respetando toda la zona táctil.
        const xs=[x0], ys=[y0];
        for (const r of rects) {
          xs.push(r.left-w-2,r.right+2); ys.push(r.top-h-2,r.bottom+2);
        }
        let mejor=movil.matches?42:60;
        for (const x of xs) for (const y of ys) {
          const c=[x+w/2,y+h/2], d=Math.hypot(c[0]-cx,c[1]-cy);
          if (d>.5 && !zona.includes(null) && !dentroPoligono(zona,...c)) continue; // un rótulo apartado no puede acabar en otra estancia
          if (d>=mejor || x<4 || x+w>innerWidth-4 || y<arriba || y+h>abajo) continue;
          if (rects.some(r=>r.left<x+w+1 && x<r.right+1 && y<r.bottom+1 && r.top<y+h+1)) continue;
          lugar={left:x,top:y,right:x+w,bottom:y+h}; mejor=d;
        }
      }
      b.style.visibility=lugar?'visible':'hidden';
      if (lugar) {
        rects.push(lugar);
        b.style.transform='translate('+lugar.left+'px,'+lugar.top+'px)';
      }
    }
  }
  return { situar,rotular,estancias,renovar };
}
