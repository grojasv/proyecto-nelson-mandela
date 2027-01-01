import test from 'node:test';
import assert from 'node:assert/strict';
import datos from '../proyectos/nelson-mandela/piso.json' with {type:'json'};
import { crearPiso } from '../src/nucleo/piso.js';
import { navegacion, distancia, entreParedes, ajustar } from '../src/visor/geometria.js';
const piso = crearPiso(datos);

for (const muebles of [true,false]) test('cada tramo del recorrido pasa por las puertas ' + (muebles?'con':'sin') + ' muebles', () => {
  const nav = navegacion(piso,muebles);
  let de = datos.recorrido.at(-1).en;
  for (const {en,espacio} of datos.recorrido) {
    const ruta = nav.ruta(de,en);
    assert.ok(ruta,espacio);
    for (const p of ruta) {
      assert.ok(distancia(nav.mover(de,p),p) < 1e-6,espacio);
      de = p;
    }
    assert.deepEqual(de,en);
  }
  assert.ok(nav.libre(nav.cerca([.5,2],'estar')));
  assert.equal(nav.ruta(de,[-1,-1]),null);
});

test('imán, ancho del salón y paso abierto', () => {
  const [a,b] = entreParedes(piso,[1,2,0],0);
  assert.equal(piso.medir(a,b).metros,2.856);
  assert.deepEqual(ajustar(piso,[.03,2,0],.05),a);
  assert.deepEqual(ajustar(piso,[.02,.31,.01],.05),[0,.301,0]);
  const [aFondo,bFondo]=entreParedes(piso,[2,2,0],1);
  assert.deepEqual(aFondo,[2,0,0]);
  assert.deepEqual(bFondo,[2,8.033,0]); // Paso a la cocina sin puerta.
  assert.equal(piso.hueco.get(piso.origenDePunto(aFondo).id).tipo,'balconera');
  const [ventana]=entreParedes(piso,[4.4,2,1.3],1);
  assert.deepEqual(ventana,[4.4,0,1.3]);
  assert.equal(piso.hueco.get(piso.origenDePunto(ventana).id).tipo,'ventana');
  assert.equal(entreParedes(piso,[2,2,10],1),null);
});

import { PerspectiveCamera, Vector3 } from 'three';
import { calibrar } from '../src/visor/camara.js';
test('la proyección conserva las filas de la calibración, incluido el alabeo',()=>{
  const c = new PerspectiveCamera();
  const p = [4,2,1.5], R = [[.8,0,-.6],[-.6,0,-.8],[0,-1,0]];
  calibrar(c,{p,R,fovVertical:64},1.6);
  const v = [.5,-2,1];
  const q = new Vector3(p[0]+v[0],p[2]+v[2],p[1]+v[1]).project(c);
  const [x,y,z] = R.map(f=>f.reduce((s,n,i)=>s+n*v[i],0));
  const f = 1/Math.tan(32*Math.PI/180);
  assert.ok(Math.abs(q.x-f*x/(z*1.6))<1e-12 && Math.abs(q.y+f*y/z)<1e-12);
});

import { crearVisita } from '../src/visor/visita.js';
for (const reducido of [false,true]) test('recorrido automático completo, movimiento reducido '+reducido,()=>{
  const v=crearVisita(piso,()=>reducido,assert.fail);
  v.irA('recorrido');
  const paradas=new Set();
  for (let i=0;i<12000&&!v.pausa;i++) {
    const anterior=v.p;
    v.actualizar(1/50);
    if (!reducido) assert.ok(distancia(anterior,v.p)<.04);
    assert.ok(piso.espacioEn(...v.p));
    if (distancia(datos.recorrido[v.paso].en,v.p)<.001) paradas.add(v.paso);
  }
  assert.equal(paradas.size,datos.recorrido.length);
  assert.ok(v.pausa);
});

import { crearCamara } from '../src/visor/camara.js';
for (const [w,h,arriba,abajo] of [[360,640,62,571],[640,360,65,295],[1280,800,76,720]]) {
  test(`la maqueta cabe entre las barras a ${w} × ${h}`,()=>{
    const visita=crearVisita(piso,()=>false,assert.fail);
    const camara=crearCamara(piso,visita);
    visita.irA('maqueta');
    camara.tamano(w,h,arriba,abajo);
    camara.actualizar();
    const comprobar=p=>{
      const [x,y]=camara.proyectar(p);
      assert.ok(x>0 && x<w && y>arriba && y<abajo,p.join(', '));
    };
    for (const e of datos.espacios) for (const p of e.poligono) comprobar([...p,0]);
    for (const {caja:[a,b,u,v],z} of piso.solidos) {
      for (const x of [a,u]) for (const y of [b,v]) for (const h of z) comprobar([x,y,h]);
    }
  });
}

test('activar movimiento reducido a mitad de camino completa el tramo',()=>{
  let reducido=false;
  const visita=crearVisita(piso,()=>reducido,assert.fail);
  visita.irA('recorrido');
  visita.actualizar(1/60);
  assert.ok(visita.enCamino);
  reducido=true;
  assert.ok(visita.actualizar(1/60));
  assert.deepEqual(visita.p,datos.recorrido[0].en);
  assert.equal(visita.enCamino,false);
});

test('al llegar a una estancia andando se recupera la mirada de su parada',()=>{
  const visita=crearVisita(piso,()=>false,assert.fail);
  for (const {en,mira,espacio} of datos.recorrido) {
    visita.cabeceo=1;
    visita.andar(en,mira);
    let cuadros=0;
    while (visita.actualizar(.025)) assert.ok(++cuadros<2000,espacio);
    const llegada=visita.camara();
    visita.saltar(en,mira);
    const parada=visita.camara();
    assert.deepEqual(llegada.p,parada.p);
    assert.ok(Math.abs(Math.atan2(Math.sin(llegada.rumbo-parada.rumbo),Math.cos(llegada.rumbo-parada.rumbo)))<1e-8);
    assert.equal(llegada.cabeceo,parada.cabeceo);
  }
});

test('la cámara incluye el exterior y recorta la línea de fondo detrás del observador',()=>{
  const visita=crearVisita(piso,()=>false,assert.fail);
  const camara=crearCamara(piso,visita);
  camara.tamano(390,844);
  camara.actualizar();
  assert.equal(camara.c.near,.05);
  assert.ok(camara.c.far>=600);
  const [a,b]=entreParedes(piso,[1.5,2,0],1);
  assert.ok(camara.proyectar(a));
  assert.equal(camara.proyectar(b),null);
  const [x,y]=camara.recortar(a,b);
  assert.ok(Number.isFinite(x) && y>844);
});

import { datosGirados } from './girado.test.mjs';
import { aPlano, dentroPoligono } from '../src/nucleo/piso.js';
import { atraviesa, centroInterior } from '../src/visor/geometria.js';
test('imán sobre el canto oblicuo y medición al muro real, incluso con caja de corte sobredimensionada',()=>{
  const p = crearPiso(datosGirados), t = Math.tan(Math.PI/36);
  for (const y of [.25,1.9,2.7]) {
    const [a,b] = entreParedes(p,[2.8,y,1],0);
    assert.ok(distancia(a,[0,y])<1e-10 && distancia(b,[4-y*t,y])<1e-10);
  }
  const v = [4-t*2.7,2.7,0];
  const q = ajustar(p,[v[0]-.02,v[1]-.02*t,.01],.05);
  assert.ok(distancia(v,q)<1e-9 && q[2]===0);
  const h = datosGirados.huecos[0], a = aPlano(h,[3.72,1.3]), b = aPlano(h,[3.73,1.3]);
  assert.ok(distancia(ajustar(p,[...b,.01],.05),a)<1e-9);
});
test('la ruta rodea la mesa girada y la cámara ve por el hueco, sin atravesar el dintel',()=>{
  const p = crearPiso(datosGirados), nav = navegacion(p,true);
  let de = [.35,1.25];
  const ruta = nav.ruta(de,[3,1.25]);
  assert.ok(ruta.length>1);
  for (const a of ruta) {
    assert.ok(distancia(nav.mover(de,a),a)<1e-6);
    de=a;
  }
  const mira = z=>p.solidos.some(s=>atraviesa(s,[2,1.8,z],[5,1.8,z]));
  assert.equal(mira(1.55),false);
  assert.equal(mira(2.4),true);
  const v = {modo:'paseo',p:[3,1.8],rumbo:Math.PI/2,cabeceo:0,orbita:{}};
  const camara = crearCamara(p,v);
  for (const [w,h] of [[390,844],[1280,800]]) {
    v.modo='paseo'; camara.tamano(w,h); camara.actualizar(); assert.ok(camara.exterior());
    v.modo='maqueta'; camara.actualizar(); assert.ok(!camara.exterior());
    for (const s of p.solidos) for (const v of s.poligono) for (const z of s.z) {
      const [x,y] = camara.proyectar([...v,z]);
      assert.ok(x>0 && x<w && y>0 && y<h);
    }
  }
});
test('el rótulo de la estancia en L con testero oblicuo cae dentro',()=>{
  const poligono = [[0,0],[4,.3],[4,1],[1,1],[1,5],[0,5]];
  assert.ok(dentroPoligono(poligono,...centroInterior({poligono})));
});

import femu from '../proyectos/la-femu/piso.json' with {type:'json'};
test('el redondeo a milímetros no tapa el vidrio en fachadas giradas',()=>{
  const p = crearPiso(femu);
  for (const h of femu.huecos.filter(h=>h.giro)) {
    const [x,y,u,v] = h.caja, eje = u-x>v-y ? 1 : 0;
    const extremos = [-1,1].map(s=>{
      const q = [(x+u)/2,(y+v)/2]; q[eje]+=s*.25;
      return [...aPlano(h,q),1.5];
    });
    assert.ok(!p.solidos.some(s=>s.muro===h.muro && atraviesa(s,...extremos)),h.id);
  }
});

for (const muebles of [true,false]) test('La Femu: se llega andando a cada parada, estancia y balcón ' + (muebles?'con':'sin') + ' muebles',()=>{
  const nav = navegacion(crearPiso(femu),muebles), entrada = femu.recorrido[0].en;
  let de = femu.recorrido.at(-1).en;
  for (const {en,espacio} of femu.recorrido) {
    const ruta = nav.ruta(de,en);
    assert.ok(ruta,espacio);
    for (const p of ruta) { assert.ok(distancia(nav.mover(de,p),p) < 1e-6,espacio); de = p; }
    assert.deepEqual(de,en);
  }
  for (const e of femu.espacios.filter(e=>!e.id.startsWith('armario'))) assert.ok(nav.ruta(entrada,nav.cerca(centroInterior(e),e.id)),e.id);
});
