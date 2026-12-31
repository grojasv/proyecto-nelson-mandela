import * as T from 'three';
import { ajustar, limitar, limites, OJOS } from './geometria.js';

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

export function crearCamara(piso, visita, escena) {
  const c = new T.PerspectiveCamera(65,1,.025,250);
  const rayo = new T.Raycaster();
  const caja = limites(piso.datos.espacios.flatMap(e=>e.poligono));
  const o = visita.orbita;
  const ventanas = piso.datos.huecos.filter(h=>['ventana','balconera'].includes(h.tipo) && !h.celosia);
  const muros = piso.solidos.map(({caja:[a,b,u,v],z:[l,h]})=>new T.Box3(vector([a,b,l]),vector([u,v,h])));
  const recta = new T.Ray(), corte = new T.Vector3();
  function exterior() {
    if (visita.modo==='maqueta') return false;
    if (piso.espacioEn(...visita.p)?.exterior) return true;
    const frustum = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse));
    for (const {caja:[a,b,u,v],z:[l,h]} of ventanas) {
      if (!frustum.intersectsBox(new T.Box3(vector([a,b,l]),vector([u,v,h])))) continue;
      for (const x of [a+.01,(a+u)/2,u-.01]) {
        const p = vector([x,(b+v)*.5,OJOS]);
        recta.set(c.position,p.clone().sub(c.position).normalize());
        if (!muros.some(m=>recta.intersectBox(m,corte) && c.position.distanceToSquared(corte)<c.position.distanceToSquared(p))) return true;
      }
    }
    return false;
  }
  let ancho, alto;
  function tamano(w,h) {
    ancho=w; alto=h;
    const ang = Math.tan(T.MathUtils.degToRad(35/2));
    o.base = Math.max(caja.alto/(h>500?1.38:1.04),caja.ancho*h/w*.63)/ang + piso.datos.alturas.libre.valor;
    o.distancia = o.base/o.zoom;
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
    c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  function proyectar(p) {
    const q = vector(p).project(c);
    return q.z >= -1 && q.z <= 1 ? [(1+q.x)*ancho/2,(1-q.y)*alto/2] : null;
  }
  function tocar(x,y,medir) {
    rayo.setFromCamera(new T.Vector2(x*2/ancho-1,1-y*2/alto),c);
    const acierto = rayo.intersectObjects(escena.medibles,true).find(({object})=>{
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
  function centrar() { Object.assign(o,{centro:[...caja.centro],rumbo:-.25,cabeceo:-1.1,zoom:1}); }
  centrar();
  return { c, tamano, actualizar, proyectar, tocar, arrastrar, zoom, centrar, exterior };
}
