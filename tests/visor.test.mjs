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
  assert.equal(entreParedes(piso,[2,2,0],1),null);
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
