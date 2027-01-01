// Versiones de una vivienda: cómo está hoy y las reformas de sus datos (`variantes`), con sus posiciones.
// La elegida va en la dirección (`?version=…&mesa=…`) para poder mandarla a alguien.
import { crearPiso, conVariante } from '../nucleo/piso.js';
import { nombreReforma } from '../plano/reforma.js';
import { $, t, boton } from './interfaz.js';

export function crearVersion(datos) {
  const variantes=datos.variantes ?? [];
  const de=r=>variantes.find(v=>v.id===r?.variante);
  const ultima={}; // la última posición elegida en cada variante: al volver a ella, la mesa sigue donde se dejó
  const claveDe=v=>(v?.posicionesDe ?? 'posicion').toLowerCase();
  /** Devuelve siempre una versión que existe. Nada, o algo desconocido, es «hoy». */
  function validar(r) {
    const v=de(r);
    if (!v) return {};
    const p=v.posiciones?.find(k=>k.id===(r.posicion ?? ultima[v.id])) ?? v.posiciones?.[0];
    return {variante:v.id,...(p && {posicion:p.id})};
  }
  const q=new URLSearchParams(location.search);
  let actual={};
  const poner=r=>{ actual=validar(r); if (actual.posicion) ultima[actual.variante]=actual.posicion; };
  poner({variante:q.get('version'),posicion:q.get(claveDe(de({variante:q.get('version')})))});
  const version={
    variantes, validar, poner,
    get actual(){ return actual; },
    /** Para guardar en una propuesta o una vista. Hoy no se apunta. */
    get dato(){ return actual.variante && {...actual}; },
    get variante(){ return de(actual); },
    igual(r){ const o=validar(r); return o.variante===actual.variante && o.posicion===actual.posicion; },
    piso:()=>crearPiso(conVariante(datos,actual.variante,actual.posicion)),
    /** La dirección de esta versión. Si ya lo es, no se toca. */
    direccion() {
      if (!variantes.length) return location.href;
      const url=new URL(location.href), p=url.searchParams, clave=claveDe(version.variante);
      const quiere={version:actual.variante,[clave]:actual.posicion};
      const claves=new Set(['version',...variantes.map(claveDe)]);
      if ([...claves].every(k=>(p.get(k)??undefined)===quiere[k])) return location.href;
      for (const k of claves) if (quiere[k]) p.set(k,quiere[k]); else p.delete(k);
      return url.href;
    },
  };
  return version;
}

/** Los mandos «Hoy | Cocina abierta» y, en la reforma, «Isla | Península» y «Qué cambia». Sin variantes no aparecen. */
export function mandosVersion(version,elegir) {
  if (!version.variantes.length) return () => {};
  const opcion=(nombre,accion,corto)=>{
    const b=boton(nombre,null,accion); b.type='button';
    if (corto) { // en móvil, con la reforma puesta, no cabe el nombre entero
      b.innerHTML='<span class="largo"></span><span class="corto"></span>'; b.setAttribute('aria-label',nombre);
      b.firstChild.textContent=nombre; b.lastChild.textContent=corto;
    }
    return b;
  };
  const todas=[{nombre:t('hoy')},...version.variantes].map(v=>[v.id,opcion(v.nombre,()=>elegir({variante:v.id},{ensenar:true,persona:true}),v.nombreCorto)]);
  $('variantes').append(...todas.map(([,b])=>b));
  document.body.classList.add('versiones');
  $('version').hidden=false;
  let puesta;
  return function pintar() {
    const v=version.variante, {posicion}=version.actual;
    document.body.classList.toggle('reformada',!!v);
    for (const [id,b] of todas) b.setAttribute('aria-pressed',String(id===v?.id));
    $('cambia').hidden=!v;
    $('posiciones').hidden=!v?.posiciones;
    if (puesta!==v) {
      puesta=v;
      $('posiciones').setAttribute('aria-label',v?.posicionesDe ?? '');
      $('posiciones').replaceChildren(...(v?.posiciones ?? []).map(p=>{
        const b=opcion(p.nombre,()=>elegir({variante:v.id,posicion:p.id},{persona:true}));
        b.dataset.posicion=p.id;
        return b;
      }));
    }
    for (const b of $('posiciones').querySelectorAll('button')) b.setAttribute('aria-pressed',String(b.dataset.posicion===posicion));
  };
}

/** «Qué cambia»: la explicación, lo propio de la posición elegida y las cuatro listas de la obra. */
export function queCambia(contenido,{texto,obra,posicion}) {
  for (const frase of [texto,posicion?.texto]) {
    if (!frase) continue;
    const p=document.createElement('p'); p.textContent=frase; contenido.append(p);
    if (frase!==texto) { p.className='posicion'; const b=document.createElement('strong'); b.textContent=posicion.nombre+'. '; p.prepend(b); }
  }
  for (const k of ['quita','pone','queda','confirmar']) {
    if (!obra[k]?.length) continue;
    const h=document.createElement('h2'), ul=document.createElement('ul');
    h.textContent=t('obra.'+k); ul.className='obra '+k;
    for (const frase of obra[k]) { const li=document.createElement('li'); li.textContent=frase; ul.append(li); }
    contenido.append(h,ul);
  }
}

/** Línea que dice a qué versión corresponde lo que se ve. Nada si es la de hoy. */
export function rotuloVersion(piso) {
  const p=document.createElement('p');
  p.className='version'; p.textContent=nombreReforma(piso); p.hidden=!p.textContent;
  return p;
}
