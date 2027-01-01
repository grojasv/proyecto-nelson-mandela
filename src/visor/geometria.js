import { alBorde, dentroPoligono, planta } from '../nucleo/piso.js';

export const RADIO = .2;
export const OJOS = 1.55;
export const limitar = (n, min, max) => Math.max(min, Math.min(n, max));
export const distancia = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const rumboA = (a, b) => Math.atan2(b[0] - a[0], a[1] - b[1]);
export const giro = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export function limites(puntos) {
  const x = puntos.map(p => p[0]), y = puntos.map(p => p[1]);
  const x0 = Math.min(...x), y0 = Math.min(...y), x1 = Math.max(...x), y1 = Math.max(...y);
  return { x0, y0, x1, y1, ancho: x1 - x0, alto: y1 - y0, centro: [(x0+x1)/2, (y0+y1)/2] };
}

// Parámetros de corte de una recta con el contorno, en el sentido del vector d.
function cortes(pol, [x,y], [dx,dy]) {
  const ts = [];
  pol.forEach(([a,b],i) => {
    const [u,v] = pol[(i+1)%pol.length], ex = u-a, ey = v-b, det = dx*ey-dy*ex;
    if (Math.abs(det)<1e-12) return;
    const k = ((a-x)*dy-(b-y)*dx)/det;
    if (k>=-1e-9 && k<=1+1e-9) ts.push(((a-x)*ey-(b-y)*ex)/det);
  });
  return ts;
}

// Si el centro de la caja cae fuera (p. ej. estancia en L), usar el centro
// de la franja interior con mayor distancia al contorno.
export function centroInterior(e) {
  const pol = e.poligono, {centro} = limites(pol);
  if (dentroPoligono(pol,...centro)) return centro;
  const ys = [...new Set(pol.map(p=>p[1]))].sort((a,b)=>a-b);
  let mejor = centro, margen = 0;
  for (let i=1;i<ys.length;i++) {
    const y = (ys[i-1]+ys[i])/2, xs = cortes(pol,[0,y],[1,0]).sort((a,b)=>a-b);
    for (let j=1;j<xs.length;j+=2) {
      const x = (xs[j-1]+xs[j])/2, {d} = alBorde(pol,x,y);
      if (d>margen) { mejor=[x,y]; margen=d; }
    }
  }
  return mejor;
}

// Intersección segmento-prisma convexo, incluyendo tapas y dinteles.
export function atraviesa(s,a,b) {
  const d = b.map((v,i)=>v-a[i]), ts = cortes(s.poligono,a,d);
  if (!ts.length && !dentroPoligono(s.poligono,...a)) return false;
  const l = ts.length ? Math.max(0,Math.min(...ts)) : 0;
  const h = ts.length ? Math.min(1,Math.max(...ts)) : 1;
  const z = a[2]+l*d[2], w = a[2]+h*d[2];
  return l<=h && Math.min(z,w)<=s.z[1] && Math.max(z,w)>=s.z[0];
}

// Una recta puede cortar la esquina de un muro incluso si sus extremos están libres.
// Distancia mínima segmento-polígono: extremos, vértices proyectados y cruce de caras.
function despejado([x, y], [u, v], obs, r) {
  const dx = u-x, dy = v-y, largo2 = dx*dx + dy*dy;
  const r2 = r*r - 1e-10;
  for (const { caja, poligono, limites:[a,b,c,d] } of obs) {
    if (Math.max(x,u) <= a-r || Math.min(x,u) >= c+r || Math.max(y,v) <= b-r || Math.min(y,v) >= d+r) continue;
    if (!caja) {
      const choca = (i,j) => dentroPoligono(poligono,i,j) || alBorde(poligono,i,j).d < r-1e-9;
      if (choca(x,y)) return false;
      if (!largo2) continue;
      if (choca(u,v) || cortes(poligono,[x,y],[dx,dy]).some(t=>t>0 && t<1)) return false;
      for (const [i,j] of poligono) {
        const t = ((i-x)*dx+(j-y)*dy)/largo2;
        if (t>0 && t<1 && (x+t*dx-i)**2+(y+t*dy-j)**2<r2) return false;
      }
      continue;
    }
    if (Math.max(a-x,0,x-c)**2 + Math.max(b-y,0,y-d)**2 < r2 ||
        Math.max(a-u,0,u-c)**2 + Math.max(b-v,0,v-d)**2 < r2) return false;
    if (!largo2) continue;
    for (const i of [a,c]) for (const j of [b,d]) {
      const t = ((i-x)*dx + (j-y)*dy)/largo2;
      if (t > 0 && t < 1 && (x+t*dx-i)**2 + (y+t*dy-j)**2 < r2) return false;
    }
    const tx = dx ? [(a-x)/dx,(c-x)/dx] : [-Infinity,Infinity];
    const ty = dy ? [(b-y)/dy,(d-y)/dy] : [-Infinity,Infinity];
    if ((!dx && (x<a || x>c)) || (!dy && (y<b || y>d))) continue;
    if (Math.max(0, Math.min(...tx), Math.min(...ty)) <= Math.min(1, Math.max(...tx), Math.max(...ty))) return false;
  }
  return true;
}

export function navegacion(piso, muebles) {
  const obs = piso.obstaculos({ muebles }).map(o=>{
    const {x0,y0,x1,y1} = limites(o.poligono);
    return {...o, limites:[x0,y0,x1,y1]};
  });
  const { x0,y0,x1,y1 } = limites(piso.datos.espacios.flatMap(e => e.poligono));
  const paso = .05, i0 = Math.floor(x0/paso)-1, j0 = Math.floor(y0/paso)-1;
  const ancho = Math.ceil(x1/paso)-i0+2, alto = Math.ceil(y1/paso)-j0+2;
  const libre = p => despejado(p,p,obs,RADIO) && !!piso.espacioEn(...p);
  const mover = (de, a) => piso.mover(de, a, RADIO, obs);
  // Solo se construye al pedir una ruta. Las celdas vacías se dejan sin nodo.
  let nodos;
  function cerca(p, id) {
    if (libre(p) && (!id || piso.espacioEn(...p).id === id)) return p;
    construir();
    let mejor, d = Infinity;
    for (const q of nodos) if (q && (!id || q.id === id)) {
      const l = distancia(q.p,p);
      if (l < d) { d = l; mejor = q.p; }
    }
    return mejor;
  }
  function construir() {
    if (nodos) return;
    nodos = new Array(ancho*alto);
    for (let j=1; j<alto-1; j++) for (let i=1; i<ancho-1; i++) {
      const p = [(i+i0)*paso,(j+j0)*paso];
      if (!libre(p)) continue;
      const k = j*ancho+i;
      const q = nodos[k] = { p, id: piso.espacioEn(...p).id, vecinos: [] };
      for (const n of [nodos[k-1],nodos[k-ancho]]) if (n && despejado(n.p,p,obs,RADIO)) {
        n.vecinos.push(q); q.vecinos.push(n);
      }
    }
  }
  function ruta(de, a) {
    if (!libre(de) || !libre(a)) return null;
    if (despejado(de,a,obs,RADIO)) return [a];
    construir();
    function enlace(p) {
      let nodo, d = Infinity;
      for (const q of nodos) if (q) {
        const l = distancia(q.p,p);
        if (l < d && despejado(p,q.p,obs,RADIO)) { d = l; nodo = q; }
      }
      return nodo;
    }
    const inicio = enlace(de), fin = enlace(a);
    if (!inicio || !fin) return null;
    const prev = new Map([[inicio,null]]), cola = [inicio];
    for (const q of cola) {
      if (q === fin) break;
      for (const n of q.vecinos) if (!prev.has(n)) { prev.set(n,q); cola.push(n); }
    }
    if (!prev.has(fin)) return null;
    const inversa = [a], salida = [];
    for (let q = fin; q; q = prev.get(q)) inversa.push(q.p);
    // Elimina el zigzag de la cuadrícula. Deja un poco más de sitio al girar.
    while (inversa.length) {
      const p = salida.at(-1) ?? de;
      let i = inversa.findIndex(q => despejado(p,q,obs,RADIO+.015));
      if (i < 0 || i === inversa.length-1) i = inversa.findIndex(q => despejado(p,q,obs,RADIO));
      if (i < 0) return null;
      salida.push(inversa[i]); inversa.length = i;
    }
    return salida;
  }
  return { libre, mover, cerca, ruta };
}

// Intersección con las caras reales a la altura elegida. No se cierra un hueco de puerta.
export function entreParedes(piso, p, eje) {
  const otro = 1-eje, z = Math.abs(p[2]) < .001 ? 0 : p[2];
  let min = -Infinity, max = Infinity;
  const cierres = piso.datos.huecos.filter(h=>['ventana','balconera'].includes(h.tipo));
  const seccion = obj => {
    const ts = cortes(planta(obj),eje ? [p[otro],0] : [0,p[otro]],eje ? [0,1] : [1,0]);
    return [Math.min(...ts),Math.max(...ts)];
  };
  for (const obj of [...piso.solidos,...cierres]) {
    if (z<obj.z[0] || z>obj.z[1]) continue;
    let [l,h] = seccion(obj);
    if (obj.une) {
      const [a,b] = seccion(piso.muro.get(obj.muro));
      l=Math.max(a,l); h=Math.min(b,h);
    }
    if (l>h) continue;
    if (h<=p[eje]+.001) min=Math.max(min,h);
    if (l>=p[eje]-.001) max=Math.min(max,l);
  }
  if (!Number.isFinite(max-min) || min >= max) return null;
  const a = [...p], b = [...p];
  a[eje] = min; b[eje] = max; a[2] = b[2] = z;
  return [a,b];
}

export function ajustar(piso, punto, radio) {
  let mejor = punto, d = radio;
  function considerar(p) {
    const l = Math.hypot(...p.map((v,i) => v-punto[i]));
    if (l < d) { d = l; mejor = p; }
  }
  for (const {p} of piso.puntosIman) considerar(p);
  if (mejor !== punto) return mejor;
  function borde(a,b) {
    const u = b.map((v,i)=>v-a[i]), l = u.reduce((s,v)=>s+v*v,0);
    if (!l) return;
    const t = limitar(u.reduce((s,v,i)=>s+v*(punto[i]-a[i]),0)/l,0,1);
    considerar(a.map((v,i)=>v+t*u[i]));
  }
  for (const {poligono,techo} of piso.datos.espacios) poligono.forEach((v,i) => {
    const w = poligono[(i+1)%poligono.length];
    borde([...v,0],[...w,0]);
    if (techo.z) { borde([...v,techo.z],[...w,techo.z]); borde([...v,0],[...v,techo.z]); }
  });
  for (const obj of [...piso.datos.huecos,...piso.datos.equipamiento,...piso.falsosTechos]) {
    const pol = planta(obj), [z0,z1] = obj.z;
    pol.forEach((v,i)=>{
      const w = pol[(i+1)%pol.length];
      borde([...v,z0],[...v,z1]);
      for (const h of obj.z) borde([...v,h],[...w,h]);
    });
  }
  return mejor;
}
