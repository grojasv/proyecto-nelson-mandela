// Recreación barata de lo que se ve por las ventanas: edificio de enfrente, jardín, horizonte y la fachada propia.
import { planta, aLocal } from '../../nucleo/piso.js';
import { azar, ruido } from '../obra.js';

const BLANCA = '#e9e7e1', TOPO = '#8f877c', OSCURO = '#2b2725', CRISTAL = '#39424a';

function edificio(o, d, suelo) {
  const [x0, y0, x1, y1] = d.caja, F = d.forjados, top = F.at(-1), b = d.balcones, x = x0, n = Math.floor((y1 - y0) / b.cada);
  const q = (e, p, s0, s1, z0, z1, sig, dens = 1) => { // cara vertical: e = eje de la normal
    const pt = (s, z) => (e === 0 ? [p, s, z] : [s, p, z]);
    o.quad([pt(s0, z0), pt(s1, z0), pt(s1, z1), pt(s0, z1)], e === 0 ? [sig, 0, 0] : [0, sig, 0], [[s0, z0], [s1, z0], [s1, z1], [s0, z1]], { dens });
  };
  const ventana = (e, p, sig, s0, s1, z0, z1, hojas = 2) => { // marco oscuro algo saliente y vidrio que refleja
    const g = 0.1 * sig, c = (a0, a1, h0, h1, k0, k1) => { const [k, m] = [Math.min(p + k0, p + k1), Math.max(p + k0, p + k1)]; e === 0 ? o.caja([k, a0, h0], [m, a1, h1]) : o.caja([a0, k, h0], [a1, m, h1]); };
    o.con('ext', OSCURO, 0.6); const m = 0.09;
    c(s0, s1, z1 - 0.22, z1, 0, g); c(s0, s1, z0, z0 + m, 0, g); c(s0, s0 + m, z0, z1, 0, g); c(s1 - m, s1, z0, z1, 0, g);
    for (let k = 1; k < hojas; k++) { const a = s0 + ((s1 - s0) * k) / hojas; c(a - 0.06, a + 0.06, z0, z1, 0, g); }
    o.con('ext', CRISTAL, 0.04); q(e, p + g * 0.7, s0 + m, s1 - m, z0 + m, z1 - 0.22, sig, 0.5);
  };
  o.en({ id: 'edificio', espacio: 'exterior', capa: 'ext' });
  // cuerpo por módulos: bandas blancas y paños topo detrás de los balcones, en planos que no se pisan
  const peto = top + 1.05, tramos = [];
  let y = y1; for (let k = 0; k < n; k++) { const c = y1 - (k + 0.5) * b.cada, a = c - b.ancho / 2 - 0.35, z = c + b.ancho / 2 + 0.35; tramos.push([z, y, BLANCA], [a, z, TOPO]); y = a; }
  tramos.push([y0, y, BLANCA]);
  for (const [a, z, col] of tramos) { o.con('ext', col, 0.9); q(0, x, a, z, suelo, peto, -1); }
  o.con('ext', BLANCA, 0.9); q(1, y1, x0, x0 + 4.2, suelo, peto, 1); q(1, y1, x0 + 7.4, x1, suelo, peto, 1); o.con('ext', TOPO, 0.9); q(1, y1, x0 + 4.2, x0 + 7.4, suelo, peto, 1);
  o.con('ext', '#bdb9b0', 0.9); o.quad([[x0, y0, peto], [x1, y0, peto], [x1, y1, peto], [x0, y1, peto]], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], { dens: 0.3 });
  o.con('ext', TOPO, 0.9); o.caja([x0 + 2.6, y0 + 3, peto], [x1 - 2.6, y1 - 3, d.cubierta], { sin: ['-c'], dens: 0.6 });
  for (let p = 0; p < F.length - 1; p++) {
    const z = F[p];
    ventana(1, y1, 1, x0 + 1.6, x0 + 2.9, z + 1.05, z + 2.4); ventana(1, y1, 1, x0 + 5.1, x0 + 6.5, z + 1.05, z + 2.4); ventana(1, y1, 1, x0 + 9, x0 + 10.3, z + 1.05, z + 2.4);
    for (let k = 0; k < n; k++) {
      const c = y1 - (k + 0.5) * b.cada, a = b.ancho / 2;
      ventana(0, x, -1, c - a + 0.4, c - 0.35, z + 0.02, z + 2.35); ventana(0, x, -1, c + 0.35, c + a - 0.4, z + 0.02, z + 2.35);
      for (const s of [-7.2, -4.9, 4.9, 7.2]) ventana(0, x, -1, c + s - 0.65, c + s + 0.65, z + 1.05, z + 2.4);
      const v = b.vuelo; o.con('ext', BLANCA, 0.9); o.caja([x - v, c - a, z - 0.26], [x, c + a, z], { sin: ['+a'] });
      o.caja([x - v + 0.05, c - 0.06, z], [x, c + 0.06, z + 2.69], { sin: ['+a', '-c', '+c'] });
      o.con('ext', OSCURO, 0.6); o.caja([x - v, c - a, z + 1.02], [x - v + 0.05, c + a, z + 1.07]); for (const e of [-1, 1]) o.caja([x - v, c + e * a - (e > 0 ? 0.05 : 0), z + 1.02], [x, c + e * a + (e < 0 ? 0.05 : 0), z + 1.07], { sin: ['+a'] });
      o.con('barrotes', OSCURO, 0.6);
      const rej = (p0, p1, L, nn) => o.quad([[...p0, z + 0.02], [...p1, z + 0.02], [...p1, z + 1.03], [...p0, z + 1.03]], nn, [[0, 0], [L, 0], [L, 1], [0, 1]]);
      rej([x - v + 0.025, c - a], [x - v + 0.025, c + a], 2 * a, [-1, 0, 0]); rej([x - v, c - a + 0.025], [x, c - a + 0.025], v, [0, -1, 0]); rej([x - v, c + a - 0.025], [x, c + a - 0.025], v, [0, 1, 0]);
    }
  }
}

function fachadaPropia(o, piso, suelo) {
  const { datos } = piso, X = datos.muros.map((m) => m.caja), x0 = Math.min(...X.map((c) => c[0])), x1 = Math.max(...X.map((c) => c[2])), y = Math.min(...X.map((c) => c[1]));
  const zb = -datos.alturas.forjado.valor, zt = datos.alturas.libre.valor + datos.alturas.forjado.valor, xf = x1 + 14, za = zt + 6;
  o.en({ id: 'fachada-propia', espacio: 'exterior', capa: 'propio' }).con('ext', BLANCA, 0.92);
  const q = (a, b, c, d) => o.quad([[a, y, c], [b, y, c], [b, y, d], [a, y, d]], [0, -1, 0], [[a, c], [b, c], [b, d], [a, d]]);
  q(x0, x1, suelo, zb); q(x0, x1, zt, za); q(x1, xf, suelo, za);
  const alto = zt - zb;
  for (const h of datos.huecos.filter((k) => k.cajon && k.caja[1] <= y + 1e-3)) for (const dz of [-alto, alto]) { // mismas ventanas arriba y abajo
    const [a, , b] = h.caja, z0 = h.z[0] + dz, z1 = h.z[1] + dz; if (z0 < suelo) continue;
    o.con('ext', datos.acabados.carpinteria.color, 0.6); o.caja([a, y - 0.03, z0], [b, y, z1], { sin: ['+b'] });
    o.con('ext', CRISTAL, 0.05); const m = (a + b) / 2; for (const [c, d] of [[a + 0.1, m - 0.07], [m + 0.07, b - 0.1]]) o.quad([[c, y - 0.032, z0 + 0.1], [d, y - 0.032, z0 + 0.1], [d, y - 0.032, z1 - 0.28], [c, y - 0.032, z1 - 0.28]], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
}

/** Plantas del jardín: [{ tipo, x, y, z, alto, giro }]. Las dibuja la escena como láminas que miran a la cámara. */
export function vegetacion(piso) {
  const e = piso.datos.exterior; if (!e) return [];
  if (!e.jardin) return (e.arboles ?? []).map((p,i) => ({
    tipo:p.tipo ?? (i%2 ? 'arbol1' : 'arbol2'), x:p.x, y:p.y, z:p.z ?? e.suelo ?? -9,
    alto:p.alto ?? p.altura ?? 11, giro:i%3===0,
  }));
  const { x: [x0, x1], y: [y0, y1] } = e.jardin, r = azar(77), l = [], senda = sendaEn(e);
  const libre = (x, y, d) => Math.abs(x - senda(y)) > d && l.every((a) => a.tipo[0] !== 'a' || Math.hypot(a.x - x, a.y - y) > 4.4);
  for (let k = 0, n = 0; n < 34 && k < 900; k++) { const x = x0 + 1 + r() * (x1 - x0 - 7), y = y1 - 7 - (r() ** 1.35) * (y1 - y0 - 8); if (!libre(x, y, 2.6)) continue; n++; l.push({ tipo: r() < 0.55 ? 'arbol1' : 'arbol2', x, y, z: e.suelo, alto: 5 + r() * 3.4, giro: r() < 0.5 }); }
  for (let k = 0; k < 26; k++) l.push({ tipo: 'mata1', x: x1 - 1.6 - r() * 1.1, y: y1 - 4.5 - k * 3.5 - r(), z: e.suelo, alto: 1 + r() * 0.7, giro: r() < 0.5 }); // seto junto al edificio
  for (let k = 0; k < 60; k++) { const lado = r() < 0.5 ? -1 : 1, y = y1 - 1 - r() * (y1 - y0) * 0.75; l.push({ tipo: r() < 0.5 ? 'mata1' : 'mata2', x: senda(y) + lado * (1.7 + r() * 1.5), y, z: e.suelo, alto: 0.6 + r() * 0.75, giro: r() < 0.5 }); }
  return l;
}
const sendaEn = (e) => (y) => e.jardin.x[1] - 11 + 3.2 * Math.sin((y - e.jardin.y[1]) * 0.075);

export function ponerExterior(o, piso) {
  const e = piso.datos.exterior; if (!e) return;
  if (!e.jardin) {
    if (!e.edificios && !e.arboles) return;
    calle(o,piso,e.suelo ?? -9);
    sombras(o,piso);
    return;
  }
  const s = e.suelo, { x: [x0, x1], y: [y0, y1] } = e.jardin, senda = sendaEn(e);
  o.en({ id: 'jardin', espacio: 'exterior', capa: 'ext' });
  const plano = (a, b, c, d, z, dens) => o.quad([[a, b, z], [c, b, z], [c, d, z], [a, d, z]], [0, 0, 1], [[a, b], [c, b], [c, d], [a, d]], { dens });
  o.con('cesped', '#ffffff', 1); plano(x0, y0, x1, y1, s, 1);
  o.con('senda', '#ffffff', 0.95); plano(x0, y1, 45, 12, s, 0.5); // acera junto a la fachada
  { const n = 60; o.rejilla(2, n, (i, j) => { const y = y1 + ((y0 - y1) * j) / n; return [senda(y) + (i - 1) * 0.95, y, s + 0.03]; }, { uv: (i, j) => [i * 0.95, (j / n) * (y1 - y0)], normal: () => [0, 0, 1] }); }
  // terreno lejano y horizonte
  o.con('cesped', '#d6d2c4', 1, 0, 0.85); for (const c of [[-420, -420, x0, 420], [45, -420, 420, 420], [x0, -420, 45, y0], [x0, 12, 45, 420], [x1, y0, 45, y1]]) plano(...c, s - 0.04, 1);
  horizonte(o,s);
  if (e.edificio) edificio(o, e.edificio, s);
  fachadaPropia(o, piso, s);
  sombras(o,piso);
}

function sombras(o,piso) {
  // sombras de los árboles: solo existen al hornear
  o.en({ id: 'sombra-arbol', espacio: 'exterior', capa: 'horno' }).con('ext', '#4a5a33', 1);
  for (const p of vegetacion(piso)) {
    const R = p.alto * (p.tipo[0] === 'a' ? 0.3 : 0.45), c = p.tipo[0] === 'a' ? p.alto * 0.66 : p.alto * 0.45;
    o.torno([p.x, p.y, p.z + c - R], Array.from({ length: 7 }, (_, k) => { const t = (k / 6) * Math.PI; return [R * Math.sin(t), R * (1 - Math.cos(t))]; }), 10);
    if (p.tipo[0] === 'a') o.cilindro([p.x, p.y, p.z], [p.x, p.y, p.z + c], 0.12, 0.09, 6);
  }
}

// Fachadas urbanas. Solo se detallan los paños que miran hacia la vivienda.
function calle(o,piso,suelo) {
  const { datos } = piso, ext = datos.exterior, r = azar(92);
  const puntos = datos.espacios.flatMap(e => e.poligono);
  const centro = [0,1].map(k => puntos.reduce((a,p)=>a+p[k],0)/puntos.length);
  o.en({ id:'calle', espacio:'exterior', capa:'ext' }).con('ext','#777671',1,0,.7);
  o.quad([[-400,-400,suelo],[400,-400,suelo],[400,400,suelo],[-400,400,suelo]],[0,0,1],[[0,0],[1,0],[1,1],[0,1]]);
  horizonte(o,suelo);
  for (const d of ext.edificios ?? []) o.enPlanta(d,()=>{
    const [x,y,u,v] = d.caja, [cx,cy] = aLocal(d,centro);
    const n = d.plantas ?? 5, alto = d.alto ?? d.altura ?? n*3, paso = alto/n;
    o.en({ id:d.id ?? 'edificio', espacio:'exterior', capa:'ext' }).con('ext',d.color ?? BLANCA,.9);
    o.caja([x,y,suelo],[u,v,suelo+alto],{ sin:['-c'] });
    o.con('ext','#aca496',.85);
    o.caja([x-.12,y-.12,suelo+alto],[u+.12,v+.12,suelo+alto+.22]);
    o.caja([x+2,y+2,suelo+alto+.22],[u-2,v-2,suelo+alto+1.6]);
    const frente = (p,a,b,w) => o.local([...p,suelo],[...a,0],[...b,0],[0,0,1],()=>{
      const columnas = Math.max(1,Math.floor(w/(d.cada ?? 3.2))), ancho = w/columnas;
      o.con('senda','#dedbd7',.96); o.caja([0,0,0],[w,2.3,.14],{ sin:['-c','-b'] });
      o.con('ext','#706b64',.8); o.caja([0,0,.14],[w,.08,.54]);
      for (let j=0;j<n;j++) for (let i=0;i<columnas;i++) {
        const balcon = d.balcones && j>0 && i%2===0;
        const x = ancho*(i+.5), m = Math.min(ancho*.34,balcon ? 1 : .73), z = j*paso;
        const a = z+(balcon ? .08 : .31*paso), h = z+.81*paso;
        const plano = (l,u,b,c,f,mat,col,brillo) => {
          o.con(mat,col,brillo);
          o.quad([[l,b,c],[u,b,c],[u,b,f],[l,b,f]],[0,1,0],[[0,0],[u-l,0],[u-l,f-c],[0,f-c]],{dens:.65});
        };
        plano(x-m,x+m,.018,a,h,'ext',OSCURO,.55);
        const cristal = r()<.65 ? CRISTAL : '#607079';
        for (const s of [-1,1]) {
          const p = x+s*m/2;
          plano(p-m/2+.065,p+m/2-.065,.035,a+.05,h-.08,'ext',cristal,.1);
        }
        const cierre = r();
        if (cierre>.48) plano(x-m,x+m,.05,h-(h-a)*(cierre-.45)*1.7,h,'ext','#b9b4a9',.8);
        o.con('ext','#cfc8bc',.85); o.caja([x-m-.06,0,a-.06],[x+m+.06,.16,a]);
        if (!balcon) continue;
        const l = x-m-.28, u = x+m+.28;
        o.con('ext','#d9d3c9',.86); o.caja([l,0,z-.16],[u,.96,z+.04]);
        o.con('ext',OSCURO,.48); o.caja([l,.91,z+1.02],[u,.96,z+1.07]);
        plano(l,u,.94,z+.04,z+1.02,'barrotes',OSCURO,.58);
        for (const k of [l,u]) o.caja([k-.015,0,z+1.02],[k+.015,.92,z+1.07]);
      }
    });
    if (cy<y || cy>v) frente([x,cy<y ? y : v],[1,0],[0,cy<y ? -1 : 1],u-x);
    if (cx<x || cx>u) frente([cx<x ? x : u,y],[0,1],[cx<x ? -1 : 1,0],v-y);
  });
  // Continuación de los paños reales por encima y por debajo del forjado.
  const F = datos.alturas.forjado.valor, H = datos.alturas.libre.valor;
  o.en({ id:'fachada-propia', espacio:'exterior', capa:'propio' }).con('ext',BLANCA,.92);
  for (const m of datos.muros.filter(m=>m.tipo==='fachada')) {
    const pol = planta(m);
    pol.forEach(([x,y],i)=>{
      const [u,v] = pol[(i+1)%pol.length], l = Math.hypot(u-x,v-y);
      const n = [(v-y)/l,(x-u)/l,0];
      if ((x-centro[0])*n[0]+(y-centro[1])*n[1]<0) n.forEach((v,j)=>n[j]=-v);
      for (const [a,b] of [[suelo,-F],[H+F,H+F+6]]) {
        o.quad([[x,y,a],[u,v,a],[u,v,b],[x,y,b]],n,[[0,a],[l,a],[l,b],[0,b]]);
      }
    });
  }
}

function horizonte(o,s) {
  for (const [R, h, col, sem, luz] of [[234, 18, '#8fa0a0', 3, 0.95], [205, 11, '#74856f', 8, 0.8], [170, 7.5, '#66764f', 15, 0.62]]) {
    o.con('ext', col, 1, 0, luz); const n = 220;
    o.rejilla(n, 1, (i, j) => { const t = (i / n) * 6.283185, c = Math.cos(t), k = Math.sin(t), rr = 0.62 + 0.3 * ruido(c * 3.1 + 9, k * 3.1, sem) + 0.13 * ruido(c * 14, k * 14, sem + 1) + 0.07 * ruido(c * 45, k * 45, sem + 2); return [c * R, k * R, j ? s + h * Math.max(rr, 0.1) : s - 1]; }, { cierraU: true, normal: () => [0, 0, 1] });
  }
}
