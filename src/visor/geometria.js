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

// Una recta puede cortar la esquina de un muro incluso si sus extremos están libres.
// Distancia mínima segmento-rectángulo: extremos, vértices proyectados y cruce de caras.
function despejado([x, y], [u, v], obs, r) {
  const dx = u-x, dy = v-y, largo2 = dx*dx + dy*dy;
  const r2 = r*r - 1e-10;
  for (const { caja: [a,b,c,d] } of obs) {
    if (Math.max(x,u) <= a-r || Math.min(x,u) >= c+r || Math.max(y,v) <= b-r || Math.min(y,v) >= d+r) continue;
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
  const obs = piso.obstaculos({ muebles });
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
  for (const {caja, z:[abajo,arriba]} of [...piso.solidos,...cierres]) {
    if (z < abajo || z > arriba || p[otro] < caja[otro] || p[otro] > caja[otro+2]) continue;
    if (caja[eje+2] <= p[eje]+.001) min = Math.max(min,caja[eje+2]);
    if (caja[eje] >= p[eje]-.001) max = Math.min(max,caja[eje]);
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
    considerar(a.map((v,i) => limitar(punto[i],Math.min(v,b[i]),Math.max(v,b[i]))));
  }
  for (const {poligono,techo} of piso.datos.espacios) poligono.forEach((v,i) => {
    const w = poligono[(i+1)%poligono.length];
    borde([...v,0],[...w,0]);
    if (techo.z) { borde([...v,techo.z],[...w,techo.z]); borde([...v,0],[...v,techo.z]); }
  });
  for (const {caja:[a,b,c,e],z} of [...piso.datos.huecos,...piso.datos.equipamiento]) {
    for (const x of [a,c]) for (const y of [b,e]) {
      borde([x,y,z[0]],[x,y,z[1]]);
      for (const h of z) { borde([a,y,h],[c,y,h]); borde([x,b,h],[x,e,h]); }
    }
  }
  return mejor;
}
