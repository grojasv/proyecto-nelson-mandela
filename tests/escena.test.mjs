import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { crearPiso } from '../src/nucleo/piso.js';
import { construir, repartir, fundir, empaquetar, PLANOS } from '../src/escena/malla.js';
import { volumenes } from '../src/escena/partes/muros.js';
import { piezasParaExportar } from '../src/escena/exportable.js';
import { leerPlanta, huella } from '../src/escena/tintes.js';
import { crearDescarga } from '../src/escena/descarga.js';

const raiz = new URL('..', import.meta.url), leer = (r) => fs.readFileSync(new URL(r, raiz));
const datos = JSON.parse(leer('proyectos/nelson-mandela/piso.json')), piso = crearPiso(datos), TOL = 0.005;
const b = leer('public/escena/planta.bin'), recursos = { planta: leerPlanta(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) };
const piezas = construir(piso, { recursos });
const limites = (l) => { const r = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]; for (const p of l) for (let i = 0; i < p.pos.length; i++) { r[0][i % 3] = Math.min(r[0][i % 3], p.pos[i]); r[1][i % 3] = Math.max(r[1][i % 3], p.pos[i]); } return r; };
const cerca = (a, e, m) => assert.ok(Math.abs(a - e) < TOL, `${m}: ${a.toFixed(4)} frente a ${e}`);

// Rayo contra los triángulos de la obra (muros, suelos y techos tal como se dibujan)
const OBRA = new Set(['blanco', 'azulejo', 'roble', 'gres', 'techo', 'fachada', 'canto']);
const tri = piezas.filter((p) => OBRA.has(p.id) && ['fijo', 'techo'].includes(p.capa)).flatMap((p) => { const r = []; for (let i = 0; i < p.idx.length; i += 3) r.push([0, 1, 2].map((k) => p.pos.slice(p.idx[i + k] * 3, p.idx[i + k] * 3 + 3))); return r; });
function rayoMalla(o, d) {
  let t = Infinity;
  for (const [A, B, C] of tri) {
    const e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], f = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], p = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], det = e[0] * p[0] + e[1] * p[1] + e[2] * p[2];
    if (Math.abs(det) < 1e-12) continue;
    const s = [o[0] - A[0], o[1] - A[1], o[2] - A[2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det; if (u < -1e-6 || u > 1 + 1e-6) continue;
    const q = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < -1e-6 || u + v > 1 + 1e-6) continue;
    const k = (f[0] * q[0] + f[1] * q[1] + f[2] * q[2]) / det; if (k > 1e-6 && k < t) t = k;
  }
  return t;
}
const V = volumenes(piso), cajas = [...V.muros, ...V.falsos, ...V.suelo, ...V.cubierta];
function rayoDatos(o, d) {
  let t = Infinity;
  for (const [m, M] of cajas) {
    let a = -Infinity, z = Infinity;
    for (let k = 0; k < 3; k++) { if (Math.abs(d[k]) < 1e-12) { if (o[k] < m[k] || o[k] > M[k]) { a = Infinity; break; } continue; } const u = (m[k] - o[k]) / d[k], v = (M[k] - o[k]) / d[k]; a = Math.max(a, Math.min(u, v)); z = Math.min(z, Math.max(u, v)); }
    if (a <= z && a > 0 && a < t) t = a;
  }
  return t;
}

test('la malla coincide con las cajas de los datos a menos de 5 mm', () => {
  let s = 5; const azar = () => (s = (s * 48271) % 2147483647) / 2147483647; let n = 0, peor = 0;
  for (const e of datos.espacios) {
    if (e.exterior || e.util) continue;
    const xs = e.poligono.map((p) => p[0]), ys = e.poligono.map((p) => p[1]);
    for (let i = 0; i < 90; i++) {
      const o = [Math.min(...xs) + azar() * (Math.max(...xs) - Math.min(...xs)), Math.min(...ys) + azar() * (Math.max(...ys) - Math.min(...ys)), 0.05 + azar() * 2]; if (piso.espacioEn(o[0], o[1])?.id !== e.id) continue;
      const a = azar() * 6.283, c = azar() * 2 - 1, r = Math.sqrt(1 - c * c), d = [r * Math.cos(a), r * Math.sin(a), c], x = rayoMalla(o, d), y = rayoDatos(o, d);
      if (x === Infinity && y === Infinity) continue; n++; peor = Math.max(peor, Math.abs(x - y));
      assert.ok(Math.abs(x - y) < TOL, `${e.id} desde ${o.map((v) => v.toFixed(3))} hacia ${d.map((v) => v.toFixed(3))}: ${x} / ${y}`);
    }
  }
  assert.ok(n > 500, String(n));
});

test('alturas y huecos: medidos sobre la malla', () => {
  for (const e of datos.espacios.filter((k) => !k.exterior && !k.util)) {
    const [x, y] = [0.31, 0.5, 0.7].flatMap((u) => [0.31, 0.5, 0.7].map((v) => { const xs = e.poligono.map((p) => p[0]), ys = e.poligono.map((p) => p[1]); return [Math.min(...xs) + u * (Math.max(...xs) - Math.min(...xs)), Math.min(...ys) + v * (Math.max(...ys) - Math.min(...ys))]; })).find(([a, c]) => piso.espacioEn(a, c)?.id === e.id);
    cerca(rayoMalla([x, y, 1], [0, 0, 1]) + rayoMalla([x, y, 1], [0, 0, -1]), piso.techoEn(x, y), 'altura de ' + e.id);
  }
  for (const h of datos.huecos) {
    const [x0, y0, x1, y1] = h.caja, enX = x1 - x0 > y1 - y0, c = [(x0 + x1) / 2, (y0 + y1) / 2, (h.z[0] + h.z[1]) / 2], a = enX ? [1, 0, 0] : [0, 1, 0], m = a.map((v) => -v);
    cerca(rayoMalla(c, a) + rayoMalla(c, m), enX ? x1 - x0 : y1 - y0, 'ancho de ' + h.id);
    cerca(rayoMalla(c, [0, 0, 1]), h.z[1] - c[2], 'dintel de ' + h.id); cerca(rayoMalla(c, [0, 0, -1]), c[2] - h.z[0], 'antepecho de ' + h.id);
    const t = rayoMalla([...c], enX ? [0, 1, 0] : [1, 0, 0]); assert.ok(t > (enX ? y1 - y0 : x1 - x0) / 2 + 0.05, h.id + ' está tapado');
  }
});

test('la malla para exportar lleva los ids de los datos y respeta sus cajas', () => {
  const p = piezasParaExportar(piso, { muebles: true, recursos }), de = Map.groupBy(p, (q) => q.id);
  for (const m of datos.muros) { const [a, z] = limites(de.get(m.id)); [[a[0], m.caja[0]], [a[1], m.caja[1]], [z[0], m.caja[2]], [z[1], m.caja[3]], [a[2], m.z[0]], [z[2], m.z[1]]].forEach(([u, v]) => cerca(u, v, m.id)); }
  for (const l of [datos.espacios, datos.equipamiento, datos.instalaciones, datos.muebles]) for (const o of l) assert.ok(de.has(o.id), 'falta ' + o.id);
  for (const h of datos.huecos) if (h.hojas) assert.ok(de.has(h.id), 'falta ' + h.id);
  for (const q of datos.equipamiento.filter((k) => ['muebleBajo', 'muebleAlto', 'columna', 'encimera', 'frente', 'platoDucha', 'murete', 'losa'].includes(k.tipo))) {
    const [a, z] = limites(de.get(q.id)), m = q.tipo === 'murete' ? 0.011 : q.reparto === 'microondas' ? 0.019 : TOL; // albardilla y mando
    [[a[0], q.caja[0]], [a[1], q.caja[1]], [z[0], q.caja[2]], [z[1], q.caja[3]], [z[2], q.z[1]]].forEach(([u, v]) => assert.ok(Math.abs(u - v) < m + 1e-6, `${q.id}: ${u} / ${v}`));
  }
  // los muebles no se salen de su huella (lo que se posa encima puede subir más; la tela y las hojas tienen algo de vuelo)
  for (const q of datos.muebles) { const [a, z] = limites(de.get(q.id)), v = q.tipo === 'planta' ? 0.12 : 0.03; assert.ok(a[0] > q.caja[0] - v && a[1] > q.caja[1] - v && z[0] < q.caja[2] + v && z[1] < q.caja[3] + v, `${q.id}: ${a} ${z}`); assert.ok(z[2] > q.z[1] - 0.05, q.id + ' se queda bajo: ' + z[2]); }
});

test('nada degenerado y dentro del presupuesto', () => {
  let t = 0; for (const p of piezas) { assert.ok(p.pos.every(Number.isFinite) && p.nor.every(Number.isFinite) && p.uv.every(Number.isFinite), p.id); if (p.capa !== 'horno') t += p.idx.length / 3; }
  assert.ok(t < 350000, t + ' triángulos'); assert.ok(fundir(piezas, (p) => `${p.capa}|${p.espacio}|${p.mat}`).size <= 150);
  // lo que descarga una visita: lo común y la luz de una sola versión, la que más pesa
  const peso = (d, hondo) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, f) => { const u = new URL(f.name + (f.isDirectory() ? '/' : ''), d); return n + (!f.isDirectory() ? fs.statSync(u).size / 1024 : hondo && f.name !== 'luz' ? peso(u, true) : 0); }, 0);
  const carpetas = (d) => [d, ...fs.readdirSync(d, { withFileTypes: true }).filter((f) => f.isDirectory()).flatMap((f) => carpetas(new URL(f.name + '/', d)))], base = new URL('public/escena/', raiz);
  const kb = peso(base, true) + Math.max(...carpetas(new URL('luz/', base)).map((d) => peso(d))); assert.ok(kb > 4096 && kb < 12 * 1024, kb + ' KB');
});

test('formas que dependen de hacia dónde miran', () => {
  const de = Map.groupBy(piezas, (q) => q.id), mide = (l) => { const [a, z] = limites(l); return a.map((v, i) => z[i] - v); };
  for (const p of datos.instalaciones.filter((k) => k.tipo === 'aplique')) { const [x, y, z] = mide(de.get(p.id)); cerca(z, p.ancho, p.id + ' alto'); cerca(y, p.ancho, p.id + ' ancho'); assert.ok(x < 0.05, p.id + ' no es plano'); }
  for (const q of datos.equipamiento.filter((k) => k.tipo === 'platoDucha')) { // desagüe: placa de 14 cm en el punto de los datos
    const [a, z] = limites(de.get(q.id).slice(1)); for (const k of [0, 1]) { cerca((a[k] + z[k]) / 2, q.desague[k], q.id + ': centro del desagüe'); cerca(z[k] - a[k], 0.14, q.id + ': lado del desagüe'); }
  }
});

test('las paredes de los baños se exportan con su azulejo, y solo ellas', () => {
  const area = (l) => l.reduce((s, p) => { for (let i = 0; i < p.idx.length; i += 3) { const [A, B, C] = [0, 1, 2].map((k) => p.pos.slice(p.idx[i + k] * 3, p.idx[i + k] * 3 + 3)), u = B.map((v, k) => v - A[k]), w = C.map((v, k) => v - A[k]); s += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; } return s; }, 0);
  const l = piezasParaExportar(piso, { recursos }).filter((p) => p.mat === 'azulejo'), banos = datos.espacios.filter((e) => e.paredes === 'azulejo'), muros = new Set(datos.muros.map((m) => m.id));
  assert.ok(l.length && l.every((p) => muros.has(p.id)));
  for (const p of l) for (let v = 0; v < p.pos.length; v += 3) assert.ok(banos.some((e) => piso.espacioEn(p.pos[v] + p.nor[v] * 0.01 + 0, p.pos[v + 1] + p.nor[v + 1] * 0.01)?.id === e.id || e.poligono.some((q) => Math.hypot(q[0] - p.pos[v], q[1] - p.pos[v + 1]) < 0.02) || datos.huecos.some((h) => p.pos[v] > h.caja[0] - 0.02 && p.pos[v] < h.caja[2] + 0.02 && p.pos[v + 1] > h.caja[1] - 0.02 && p.pos[v + 1] < h.caja[3] + 0.02)), p.id);
  // lo mismo que se ve en la web: perímetro por altura, menos las puertas
  const vista = area(piezas.filter((p) => p.mat === 'azulejo')); assert.ok(Math.abs(area(l) - vista) < 0.05 * vista, `${area(l)} m² frente a ${vista}`);
});

test('una descarga que falla se reintenta y, si no llega, no rompe nada', async () => {
  const antes = globalThis.fetch, pedidos = [], faltan = [], bien = () => new Response('{"a":1}', { headers: { 'content-type': 'application/json' } });
  const traer = crearDescarga('/', { espera: 1, alFaltar: (r) => faltan.push(r) }), json = (r) => r.json(), veces = (r) => pedidos.filter((q) => q === '/' + r).length;
  globalThis.fetch = async (u) => {
    pedidos.push(u); const n = veces(u.slice(1));
    if (u === '/corte') throw new TypeError('Failed to fetch');
    if (u === '/no-esta') return new Response('', { status: 404 });
    if (u === '/portada') return new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }); // lo que devuelven algunos servidores en vez de un 404
    if (u === '/a-la-tercera' && n < 3) throw new TypeError('Failed to fetch');
    if (u === '/cortado' && n < 2) return new Response('{"a":');
    return bien();
  };
  try {
    assert.deepEqual(await traer('bien', json), { a: 1 }); assert.equal(veces('bien'), 1);
    assert.deepEqual(await traer('a-la-tercera', json), { a: 1 }); assert.deepEqual(await traer('cortado', json), { a: 1 });
    for (const r of ['corte', 'no-esta', 'portada']) { assert.equal(await traer(r, json), null); assert.equal(veces(r), 3, r); }
    assert.deepEqual(faltan, ['corte', 'no-esta', 'portada']);
  } finally { globalThis.fetch = antes; }
});

test('sin planta, la luz de los demás muebles sigue en su sitio', () => {
  const sin = repartir(construir(piso)).mueble, con = repartir(piezas).mueble;
  assert.ok(sin.n < con.n); assert.equal(sin.cartas.length, con.cartas.length);
  for (let i = 0; i < sin.n; i++) { const [a, b] = [sin, con].map((r) => [r.sueltos[i * 2].id, ...r.sueltos[i * 2].pos.slice(r.sueltos[i * 2 + 1] * 3, r.sueltos[i * 2 + 1] * 3 + 3)]); assert.deepEqual(a, b); }
});

test('los mapas de luz van sin pérdida', () => {
  const d = new URL('public/escena/luz/nelson-mandela/', raiz);
  for (const f of fs.readdirSync(d).filter((n) => n.endsWith('.webp'))) assert.equal(fs.readFileSync(new URL(f, d)).toString('latin1', 12, 16), 'VP8L', f);
});

test('la luz horneada corresponde a esta malla', () => {
  const l = JSON.parse(leer('public/escena/luz/nelson-mandela/luz.json')), r = repartir(piezas);
  for (const k in PLANOS) { assert.equal(l.atlas[k].cartas, r[k].cartas.length); assert.equal(l.atlas[k].sueltos, r[k].n); assert.ok(empaquetar(r[k].cartas, PLANOS[k]).escala > 5); }
  assert.equal(l.huella, huella(piezas), 'ha cambiado la malla: hay que volver a hornear (herramientas/LEEME.md)');
});

import { datosGirados } from './girado.test.mjs';
import { aLocal, aPlano, areaPoligono } from '../src/nucleo/piso.js';
import { Obra, cruz, resta, largo } from '../src/escena/obra.js';
import { ponerMuros } from '../src/escena/partes/muros.js';
import { vegetacion } from '../src/escena/partes/exterior.js';

test('objeto y punto de instalación giran sobre su centro, con sus normales', () => {
  const o = new Obra(), q = datosGirados.muebles[0];
  o.objeto(q.caja,'este',.1,(w,d)=>o.caja([0,0,0],[w,d,.5]),q.giro);
  const a = o.piezas[0];
  assert.ok(largo(resta(a.pos,[...aPlano(q,q.caja),.1]))<1e-10);
  o.enPlanta({x:1,y:3,giro:90},()=>o.caja([1,3,0],[2,4,1]));
  const b = o.piezas[1];
  assert.ok(largo(resta(b.pos,[1,3,0]))<1e-10 && largo(resta(b.nor,[0,-1,0]))<1e-10);
});

// Dos estancias con testero oblicuo y falso techo en el encuentro.
export function ejemploGirado() {
  const d = structuredClone(datosGirados), x = y => 4-Math.tan(Math.PI/36)*y;
  const pared = {tipo:'fachada',z:[0,2.6],fuente:'plano',margen:.04};
  const ventana = {tipo:'ventana',marco:.06,z:[.55,2.35],cajon:0,une:['sala',null],fuente:'plano',margen:.04};
  d.acabados = {...datos.acabados,carpinteria:{color:'#35383b'}};
  d.espacios.push({...d.espacios[0],id:'cuarto',numero:2,nombre:'Dormitorio',giro:5,
    poligono:[[0,3.12],[x(3.12),3.12],[x(6),6],[0,6]],
    techosBajos:[{poligono:[[2.7,3.12],[x(3.12),3.12],[x(6),6],[2.7,6]],z:2.28}]});
  d.muros[0].tipo='fachada';
  d.muros.push({...pared,id:'norte',caja:[-.1,-.26,4.3,0]},
    {...pared,id:'paso',tipo:'tabique',caja:[-.1,3,x(3)+.3,3.12]},
    {...pared,id:'izquierda',caja:[-.1,3.12,0,6],tipo:'medianera'},
    {...pared,id:'derecha',giro:5,poligono:[[x(3.12),3.12],[x(3.12)+.3,3.12],[x(6)+.3,6],[x(6),6]].reverse()},
    {...pared,id:'sur',caja:[-.1,6,x(6)+.3,6.2],tipo:'medianera'});
  const balcon = d.huecos[0];
  balcon.cajon=.2; balcon.z[1]=2.35; balcon.hojas.push({tipo:'corredera',carril:1,de:1.45,a:2.2});
  d.huecos.push({...ventana,id:'frontal',muro:'norte',esquina:'lateral',caja:[-.1,-.26,2.75,0],
    hojas:[{tipo:'fija',de:-.1,a:1.6},{tipo:'abatible',de:1.6,a:2.75,travesano:1.15,bisagra:'este',apertura:10}]},
    {...ventana,id:'lateral',muro:'oeste',esquina:'frontal',caja:[-.1,0,0,1.25],hojas:[{tipo:'fija',de:0,a:1.25}]},
    {...ventana,id:'puerta',tipo:'puerta',muro:'paso',caja:[2.38,3,3.32,3.12],z:[0,2.1],une:['sala','cuarto'],tapeta:.07,acabado:'roble',vidrios:3,
      hojas:[{tipo:'abatible',bisagra:'este',hacia:'cuarto',ancho:.85,alto:2.06,apertura:55}]},
    {...ventana,id:'acceso',tipo:'puerta',principal:true,muro:'derecha',giro:5,caja:[3.48,4.4,4,5.4],z:[0,2.1],une:['cuarto',null],tapeta:.07,acabado:'roble',
      hojas:[{tipo:'abatible',bisagra:'sur',hacia:'cuarto',ancho:.91,alto:2.06,apertura:0}]});
  d.exterior = {suelo:-9,edificios:[
    {caja:[-17,-27,22,-16],giro:4,alto:16,plantas:5,color:'#cfb99f',balcones:true},
    {caja:[18,-12,28,21],giro:5,alto:14,plantas:4,color:'#d4cec1',balcones:true}],
    arboles:[{x:1,y:-8,alto:12},{x:-9,y:-9,alto:11},{x:11,y:-5,alto:13},{x:10,y:5,alto:10.5}]};
  return d;
}

const areaCara = p => {
  let a = 0;
  for (let i=0;i<p.idx.length;i+=3) {
    const [u,v,w] = p.idx.slice(i,i+3).map(k=>p.pos.slice(k*3,k*3+3));
    a+=largo(cruz(resta(v,u),resta(w,u)))/2;
  }
  return a;
};
function comprobarCierre(o,cercanos) {
  for (const [oculta,retirados] of [['corte',[]],['techo',[]],['techo',cercanos]]) {
    const aristas = new Map(), caras = new Set();
    for (const p of o.piezas.filter(p=>p.capa!==oculta && p.id!=='zocalo' && !retirados.includes(p.retirar) && (!p.mostrar || retirados.includes(p.mostrar)))) {
      for (let i=0;i<p.idx.length;i+=3) {
        const t = p.idx.slice(i,i+3).map(k=>p.pos.slice(k*3,k*3+3).map(n=>Math.round(n*1e8)).join());
        assert.equal(new Set(t).size,3);
        const clave = [...t].sort().join('|');
        assert.ok(!caras.has(clave),clave); caras.add(clave);
        t.forEach((v,j)=>{
          const k = [v,t[(j+1)%3]].sort().join('|');
          aristas.set(k,(aristas.get(k)??0)+1);
        });
      }
    }
    for (const [k,v] of aristas) assert.equal(v,2,k);
  }
}
test('la envolvente girada es estanca con techo y sin él, sin caras duplicadas',()=>{
  const d = ejemploGirado(), o = new Obra();
  ponerMuros(o,crearPiso(d));
  comprobarCierre(o,['este','sur','derecha']);
  const bajos = d.espacios[1].techosBajos[0], suma = filtro=>o.piezas.filter(filtro).reduce((a,p)=>a+areaCara(p),0);
  cerca(suma(p=>p.id==='techo' && p.pos[2]===bajos.z),areaPoligono(bajos.poligono),'falso techo');
  cerca(suma(p=>p.id==='techo' && p.pos[2]===2.6)+areaPoligono(bajos.poligono),d.espacios.reduce((a,e)=>a+areaPoligono(e.poligono),0),'techo');
  for (const p of o.piezas.filter(p=>p.mat==='roble' && p.espacio==='cuarto')) {
    for (let i=0;i<p.uv.length/2;i++) assert.deepEqual(p.uv.slice(i*2,i*2+2),aLocal(d.espacios[1],p.pos.slice(i*3,i*3+2)));
  }
  const cartas = repartir(o.piezas).fijo.cartas;
  assert.ok(cartas.some(c=>c.marco && Math.abs(c.pieza.nor[0])>.9 && Math.abs(c.pieza.nor[1])>.05));
  for (const c of cartas.filter(c=>c.marco)) c.uv.forEach(([u,v],i)=>{
    const [a,b,,d] = c.marco;
    const q = a.map((k,j)=>k+u*(b[j]-k)+v*(d[j]-k));
    const k = c.vertices[i];
    assert.ok(largo(resta(q,c.pieza.pos.slice(3*k,3*k+3)))<1e-6);
  });
});

test('carpinterías y calle giradas, con las mismas piezas al exportar',()=>{
  const d = ejemploGirado(), p = crearPiso(d), l = construir(p);
  assert.equal(vegetacion(p).length,d.exterior.arboles.length);
  assert.ok(l.some(p=>p.capa==='ext' && p.mat==='barrotes'));
  for (const piezas of [l,piezasParaExportar(p)]) {
    assert.ok(piezas.every(p=>[p.pos,p.nor,p.uv,p.col].every(a=>a.every(Number.isFinite))));
    const de = id=>piezas.filter(p=>p.id===id);
    assert.equal(de('puerta').filter(p=>p.mat==='acido').length,3);
    assert.ok(de('acceso').some(p=>p.mat==='madera'));
    assert.equal(de('frontal').filter(p=>p.mat==='vidrio').length,3);
    const vidrios = de('balconera').filter(p=>p.mat==='vidrio');
    assert.equal(vidrios.length,2);
    const [a,b] = vidrios.map(p=>aLocal(d.huecos[0],p.pos));
    cerca(Math.abs(a[0]-b[0]),.065,'distancia entre carriles');
  }
  const exportadas = piezasParaExportar(p);
  for (const m of [...d.muros,...d.espacios]) assert.ok(exportadas.some(p=>p.id===m.id),m.id);
});

import femu from '../proyectos/la-femu/piso.json' with {type:'json'};
import { ponerHuecos } from '../src/escena/partes/huecos.js';

test('La Femu: techos de exteriores, lamas en x y las dos hojas con travesaño',()=>{
  const p = crearPiso(femu), o = new Obra();
  ponerMuros(o,p);
  comprobarCierre(o,['fachada-este','fachada-sur','balcon-sur','esquina-ventana-sur','esquina-ventana-este']);
  ponerHuecos(o,p);
  for (const e of femu.espacios.filter(e=>e.exterior)) {
    const techo = o.piezas.filter(q=>q.id==='techo' && q.espacio===e.id && q.capa==='techo' && q.pos[2]===e.techo.z);
    cerca(techo.reduce((s,q)=>s+areaCara(q),0),p.areaEspacio(e.id),e.id);
  }
  const suelo = o.piezas.find(q=>q.mat==='maderaMiel' && q.espacio==='estar');
  assert.ok(suelo);
  assert.deepEqual(suelo.uv.slice(0,2),femu.acabados.maderaMiel.sentido==='x' ? [suelo.pos[1],suelo.pos[0]] : suelo.pos.slice(0,2));
  assert.ok(o.piezas.some(q=>q.mat==='robleMiel' && q.id==='puerta-cocina'));
  for (const h of femu.huecos.filter(h=>h.esquina)) {
    const vidrios = o.piezas.filter(q=>q.id===h.id && q.mat==='vidrio');
    assert.equal(vidrios.length,2);
    const [a,b] = vidrios.map(q=>limites([q]));
    assert.ok(a[1][2]<h.hojas[0].travesano && b[0][2]>h.hojas[0].travesano);
  }
});

test('La Femu: cada cara de pared es de la estancia que la ve, con su acabado y su rodapié',()=>{
  const p = crearPiso(femu), o = new Obra();
  ponerMuros(o,p);
  const zocalo = femu.alturas.zocalo.acabado, acabados = new Map();
  for (const q of o.piezas) {
    if (q.capa!=='fijo' || q.nor[2]) continue;
    for (let i=0;i<q.idx.length;i+=3) {
      const c = [0,1,2].map(k=>[0,1,2].reduce((s,j)=>s+q.pos[3*q.idx[i+j]+k],0)/3);
      if (c[2]<.1 || c[2]>2.2) continue;
      const e = p.espacioEn(c[0]+.01*q.nor[0],c[1]+.01*q.nor[1]);
      if (!e) continue;
      assert.notEqual(q.espacio,'fuera',`${e.id} ${c}`);
      if (!acabados.has(e.id)) acabados.set(e.id,new Set());
      acabados.get(e.id).add(q.mat);
    }
  }
  assert.ok(acabados.get('cocina').has('azulejoCocina') && acabados.get('cocina').has('liso')); // paredesDe: dos alicatadas y dos pintadas
  const conZocalo = new Set(o.piezas.filter(q=>q.id==='rodapie' || q.id==='zocalo').map(q=>{ assert.equal(q.mat,zocalo); return q.espacio; }));
  assert.ok(conZocalo.has('estar') && !conZocalo.has('cocina') && !conZocalo.has('bano1'),[...conZocalo].join());
});
