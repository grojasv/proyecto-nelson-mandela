import { limites } from './geometria.js';
import { num } from '../nucleo/piso.js';
import { $, boton } from './interfaz.js';

export function capas(piso,camara,entrar) {
  const {espacios,recorrido} = piso.datos;
  const estancias = espacios.filter(e=>!e.parteDe);
  const caja = limites(espacios.flatMap(e=>e.poligono));
  const etiquetas = estancias.map(e=>{
    const centro = limites(e.poligono).centro;
    const p = piso.espacioEn(...centro)?.id===e.id ? centro : recorrido.find(s=>s.espacio===e.id)?.en ?? centro;
    const b = boton(e.nombre,null,()=>entrar(e));
    const s = document.createElement('span');
    s.className='cifra'; s.textContent=num(piso.superficie(e.id))+' m²'; b.append(s);
    const linea=document.createElement('i');
    $('rotulos').append(linea,b);
    return {p:[...p,0],b,linea};
  });
  const mini = $('mini').querySelector('div');
  mini.innerHTML = `<svg viewBox="${[caja.x0-.5,caja.y0-.5,caja.ancho+1,caja.alto+1].join(' ')}" aria-hidden="true">
    ${espacios.map(e=>'<polygon points="'+e.poligono.join(' ')+'"/>').join('')}
    ${piso.solidos.filter(s=>s.z[0]===0).map(({caja:[x,y,a,b]})=>'<rect x="'+x+'" y="'+y+'" width="'+(a-x)+'" height="'+(b-y)+'"/>').join('')}
    <g><path d="M0 0 -1.2 -1.9Q0 -2.6 1.2 -1.9Z"/><circle r=".35"/></g>
  </svg>`;
  const puntero = mini.querySelector('g'), zonas = mini.querySelectorAll('polygon');
  function situar(p,rumbo,e) {
    puntero.setAttribute('transform','translate('+p.join(' ')+') rotate('+rumbo*180/Math.PI+')');
    zonas.forEach((n,i)=>n.classList.toggle('actual',espacios[i]===e));
  }
  function rotular() {
    const limitesUI = [$('ajustes'),$('lugar'),$('pie')].map(n=>n.getBoundingClientRect());
    const rects = limitesUI.map(({x,y,width,height})=>({x,y,w:width,h:height}));
    // Desplazamiento mínimo para que no se tapen las etiquetas en pantallas estrechas.
    const visibles = etiquetas.map(({p,b,linea})=>({q:camara.proyectar(p),b,linea,w:b.offsetWidth,h:b.offsetHeight}));
    visibles.sort((a,b)=>(a.q?.[1]??Infinity)-(b.q?.[1]??Infinity));
    visibles.forEach(({q,b,linea,w,h})=>{
      let lugar;
      if (q && q[0]>0 && q[0]<innerWidth && q[1]>0 && q[1]<innerHeight) {
        const [cx,cy] = q;
        for (const [dx,dy] of [[0,0],[-.25,0],[.25,0],[0,1],[0,-1],[.5,1],[-.5,1],[-.5,-1],[.5,-1],[0,2],[0,-2],[0,-3],[0,3]]) {
          const x = Math.max(6,Math.min(innerWidth-w-6,cx-w/2+dx*w)), y = cy-h/2+(h+4)*dy;
          if (y<64 || y+h>innerHeight-82 || rects.some(r=>r.x<x+w+3 && x<r.x+r.w+3 && y<r.y+r.h+3 && r.y<y+h+3)) continue;
          lugar={x,y,w,h}; rects.push(lugar); break;
        }
      }
      b.style.visibility = lugar?'visible':'hidden';
      linea.hidden=true;
      if (lugar) {
        b.style.transform='translate('+lugar.x+'px,'+lugar.y+'px)';
        const dx=lugar.x+w/2-q[0], dy=lugar.y+h/2-q[1];
        if (Math.abs(dx)>w/2 || Math.abs(dy)>h/2) {
          linea.hidden=false;
          linea.style.width=Math.hypot(dx,dy)+'px';
          linea.style.transform='translate('+q[0]+'px,'+q[1]+'px) rotate('+Math.atan2(dy,dx)+'rad)';
        }
      }
    });
  }
  return { situar,rotular,estancias };
}
