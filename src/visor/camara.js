import * as T from 'three';
import { planta, aPlano } from '../nucleo/piso.js';
import { ajustar, atraviesa, limitar, limites, OJOS } from './geometria.js';

const vector = ([x,y,z]) => new T.Vector3(x,z,y);
const datos = p => [p.x,p.z,p.y];

// Conservar incluso el alabeo. Las filas de R están en ejes de datos. El eje
// vertical local de Three apunta arriba y el óptico hacia -Z.
export function calibrar(c, {p, R:[r,d,f], fovVertical}, aspecto) {
  c.fov = fovVertical;
  c.aspect = aspecto;
  c.updateProjectionMatrix();
  c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false;
  c.position.copy(vector(p));
  const filas = [vector(r),vector(d).negate(),vector(f).negate()];
  c.matrixWorldInverse.set(...filas.flatMap(v=>[...v.toArray(),-v.dot(c.position)]),0,0,0,1);
  c.matrixWorld.copy(c.matrixWorldInverse).invert();
  c.matrix.copy(c.matrixWorld);
  c.quaternion.setFromRotationMatrix(c.matrixWorld);
}

export function crearCamara(piso, visita, obtenerEscena) {
  const c = new T.PerspectiveCamera(65,1,.05,700);
  const rayo = new T.Raycaster();
  const caja = limites(piso.datos.espacios.flatMap(e=>e.poligono));
  const o = visita.orbita;
  const ventanas = piso.datos.huecos.filter(h=>['ventana','balconera'].includes(h.tipo) && !h.celosia);
  const vanos = ventanas.map(h=>{
    const [x,y,u,v] = h.caja, eje = u-x>v-y ? 0 : 1;
    const caja = new T.Box3().setFromPoints(planta(h).flatMap(p=>h.z.map(z=>vector([...p,z]))));
    const puntos = [.02,.5,.98].map(t=>{
      const p = [(x+u)/2,(y+v)/2];
      p[eje]=h.caja[eje]*(1-t)+h.caja[eje+2]*t;
      return [...aPlano(h,p),limitar(OJOS,h.z[0]+.01,h.z[1]-.01)];
    });
    return {caja,puntos};
  });
  function exterior() {
    if (visita.modo==='maqueta') return false;
    if (piso.espacioEn(...visita.p)?.exterior) return true;
    const frustum = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse));
    const ojo = datos(c.position);
    for (const {caja,puntos} of vanos) {
      if (!frustum.intersectsBox(caja)) continue;
      if (puntos.some(p=>!piso.solidos.some(s=>atraviesa(s,ojo,p)))) return true;
    }
    return false;
  }
  // Los vértices de suelo y muros incluyen el espesor de las fachadas.
  // Se proyectan desde la orientación inicial para calcular la distancia de encuadre.
  const rumbo=-.25, cabeceo=-1.1;
  const inversa=new T.Quaternion().setFromEuler(new T.Euler(cabeceo,-rumbo,0,'YXZ')).invert();
  const vertices=[];
  function vertice(x,y,z) {
    vertices.push(new T.Vector3(x-caja.centro[0],z,y-caja.centro[1]).applyQuaternion(inversa));
  }
  for (const e of piso.datos.espacios) for (const [x,y] of e.poligono) vertice(x,y,0);
  for (const obj of [...piso.solidos,...piso.datos.equipamiento]) {
    for (const [x,y] of planta(obj)) for (const h of obj.z) vertice(x,y,h);
  }
  let ancho, alto, dx, dy;
  function tamano(w,h,arriba=0,abajo=h) {
    ancho=w; alto=h;
    const focal=h/(2*Math.tan(T.MathUtils.degToRad(35/2)));
    const libre=Math.max(1,abajo-arriba);
    function proyectados(d) {
      let x0=Infinity, y0=Infinity, x1=-Infinity, y1=-Infinity;
      for (const p of vertices) {
        const s=focal/(d-p.z), x=p.x*s, y=-p.y*s;
        x0=Math.min(x0,x); x1=Math.max(x1,x);
        y0=Math.min(y0,y); y1=Math.max(y1,y);
      }
      return {x:x0+x1,y:y0+y1,cabe:x1-x0<=w*.94 && y1-y0<=libre*.93};
    }
    let cerca=Math.max(...vertices.map(p=>p.z)), lejos=c.far/2;
    for (let i=0;i<20;i++) {
      const d=(cerca+lejos)/2;
      if (proyectados(d).cabe) lejos=d; else cerca=d;
    }
    o.base=lejos;
    o.distancia=o.base/o.zoom;
    const centro=proyectados(o.base);
    dx=centro.x/w;
    dy=(arriba+abajo-h-centro.y)/h;
  }
  function actualizar(foto) {
    const aspecto = ancho/alto;
    if (foto) return calibrar(c,foto,aspecto);
    c.matrixAutoUpdate = c.matrixWorldAutoUpdate = true;
    c.aspect = aspecto;
    if (visita.modo === 'maqueta') {
      c.fov = 35;
      o.distancia = o.base/o.zoom;
      const minimo = Math.asin(Math.min(1,(piso.datos.alturas.libre.valor+.1)/o.distancia));
      o.cabeceo=Math.min(o.cabeceo,-minimo);
      c.rotation.set(o.cabeceo,-o.rumbo,0,'YXZ');
      c.position.set(o.centro[0],0,o.centro[1]).addScaledVector(c.getWorldDirection(new T.Vector3()),-o.distancia);
    } else {
      c.fov = limitar(68/Math.sqrt(aspecto/1.5),58,83);
      c.rotation.set(visita.cabeceo,-visita.rumbo,0,'YXZ');
      c.position.copy(vector([...visita.p,OJOS]));
    }
    c.updateProjectionMatrix();
    if (visita.modo==='maqueta') {
      c.projectionMatrix.elements[8]=dx;
      c.projectionMatrix.elements[9]=dy;
      c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    }
    c.updateMatrixWorld();
  }
  function proyectar(p) {
    const q = vector(p).project(c);
    return q.z >= -1 && q.z <= 1 ? [(1+q.x)*ancho/2,(1-q.y)*alto/2] : null;
  }
  const despejado = (a,b) => !piso.solidos.some(s=>atraviesa(s,a,b));
  /** Parte de unos puntos que se ve desde aquí: dentro de la pantalla y sin un muro delante. */
  function ve(puntos) {
    const ojo = datos(c.position);
    return puntos.filter(p=>{
      const q = proyectar(p);
      return q && q[0]>=0 && q[0]<=ancho && q[1]>=0 && q[1]<=alto && despejado(ojo,p);
    }).length/puntos.length;
  }
  // Si el extremo queda detrás de los ojos, prolongar el trazo hasta el
  // plano cercano. El SVG recorta en pantalla, sin dibujar un punto ficticio.
  function recortar(desde,hasta) {
    const a=vector(desde).applyMatrix4(c.matrixWorldInverse);
    const b=vector(hasta).applyMatrix4(c.matrixWorldInverse);
    if (b.z<=-c.near) return null;
    const q=a.lerp(b,(-c.near-a.z)/(b.z-a.z)).applyMatrix4(c.projectionMatrix);
    return [(1+q.x)*ancho/2,(1-q.y)*alto/2];
  }
  function tocar(x,y,medir) {
    rayo.setFromCamera(new T.Vector2(x*2/ancho-1,1-y*2/alto),c);
    const acierto = rayo.intersectObjects(obtenerEscena().medibles,true).find(({object})=>{
      for (let o=object;o;o=o.parent) if (!o.visible) return false;
      return true;
    });
    if (!acierto) return null;
    const p = datos(acierto.point);
    if (!medir) return p[2] < .05 && piso.espacioEn(...p) ? p.slice(0,2) : null;
    const radio = limitar(acierto.distance * Math.tan(T.MathUtils.degToRad(c.fov/2))*24/alto,.018,.11);
    return ajustar(piso,p,radio);
  }
  function arrastrar(dx,dy,pan) {
    if (visita.modo==='maqueta') {
      if (pan) {
        const s = .63*o.distancia/alto, a = Math.sin(o.rumbo), b = Math.cos(o.rumbo);
        o.centro[0]=limitar(o.centro[0]-s*(b*dx-a*dy),caja.x0,caja.x1);
        o.centro[1]=limitar(o.centro[1]-s*(a*dx+b*dy),caja.y0,caja.y1);
      } else {
        o.rumbo -= dx*.007;
        o.cabeceo = limitar(o.cabeceo+dy*.006,-1.56,-.17);
      }
    } else {
      visita.rumbo -= dx*.005;
      visita.cabeceo = limitar(visita.cabeceo+dy*.005,-1.5,1.5);
    }
  }
  function zoom(factor) { o.zoom = limitar(o.zoom*factor,.48,6); }
  function centrar() { Object.assign(o,{centro:[...caja.centro],rumbo,cabeceo,zoom:1}); }
  centrar();
  return { c, get aumento(){return o.zoom;}, tamano, actualizar, proyectar, ve, despejado, recortar, tocar, arrastrar, zoom, centrar, exterior };
}
