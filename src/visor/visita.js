import { navegacion, distancia, rumboA, giro, limitar, limites, OJOS } from './geometria.js';

const inclinacion = -.17;

export function crearVisita(piso, reducido, avisar) {
  const recorrido = () => piso.datos.recorrido; // cambia con la versión del piso
  const inicio = recorrido().find(p => p.id && p.id === piso.datos.reforma?.inicio) ?? recorrido().find(p => p.espacio === 'estar') ?? recorrido()[0];
  const mapas = new Map();
  let nav, actual, viaje, ruta, meta, orientar, velocidad = 0, lateral = 0, frontal = 0, espera, suelto = false; // suelto: en pausa, pero yendo a la parada que se ha pedido a mano
  const v = {
    modo:'paseo', p:inicio.en, rumbo:rumboA(inicio.en,inicio.mira), cabeceo:inclinacion,
    get enCamino(){ return !!ruta?.length; },
    paso:0, pausa:false, terminado:false, muebles:true, teclas:new Set(), palanca:[0,0],
    orbita:{centro:limites(piso.datos.espacios.flatMap(e=>e.poligono)).centro,rumbo:-.25,cabeceo:-1.1,zoom:1},
    parar, actualizar, mueblesVisibles, saltar, andar, parada, irA, restaurar, camara, renovar, viajar,
  };
  mueblesVisibles(true);
  function parar() {
    viaje?.fin(); viaje = null;
    ruta = meta = orientar = null; suelto = false;
    velocidad = lateral = frontal = 0;
    v.teclas.clear(); v.palanca = [0,0];
  }
  function mueblesVisibles(valor) {
    v.muebles = valor;
    if (!mapas.has(valor)) mapas.set(valor,navegacion(piso,valor));
    nav = mapas.get(valor);
    const destino = meta, mira = orientar;
    parar();
    v.p = nav.cerca(v.p,piso.espacioEn(...v.p)?.id) ?? nav.cerca(v.p);
    if (destino) andar(destino,mira);
  }
  /** El piso ha cambiado de versión: se sigue en el mismo sitio, o en el libre más cercano. En el recorrido, en la misma parada. */
  function renovar() {
    const antes=actual, w=viaje;
    mapas.clear(); viaje=null;
    mueblesVisibles(v.muebles);
    if (w) { viaje=w; w.a=nav.cerca(w.a,piso.espacioEn(...w.a)?.id) ?? w.a; } // el giro hacia la cocina sigue, a un sitio libre en la versión nueva
    if (v.modo!=='recorrido') return;
    actual=recorrido()[v.paso];
    if (String(antes?.en)===String(actual.en) && String(antes?.mira)===String(actual.mira)) return;
    if (v.enCamino) return andar(actual.en,actual.mira);
    parar();
    v.p=nav.cerca(actual.en,actual.espacio) ?? v.p; v.rumbo=rumboA(v.p,actual.mira); v.cabeceo=inclinacion;
  }
  function irA(modo) {
    parar();
    v.modo = modo;
    if (modo === 'recorrido') parada(0);
  }
  function saltar(p, mira) {
    const e = piso.espacioEn(...p);
    const q = nav.cerca(p,e?.id);
    if (!q) return avisar('sinRuta');
    irA('paseo');
    v.p = q;
    if (mira && distancia(q,mira)>.05) v.rumbo=rumboA(q,mira);
    v.cabeceo=inclinacion;
  }
  function andar(p, mira) {
    parar();
    const id = piso.espacioEn(...p)?.id;
    const fin = id && nav.cerca(p,id);
    ruta = fin && nav.ruta(v.p,fin);
    if (!ruta) { v.pausa = true; avisar('sinRuta'); return; }
    meta = fin; orientar = mira;
    // Con movimiento reducido se omite la animación del camino ya validado.
    if (reducido()) completarTramo();
  }
  /** Lleva la mirada a un sitio en línea recta y sin andar. La promesa se cumple al llegar, o antes si alguien toca o anda. */
  function viajar(p, mira, segundos) {
    parar();
    const a = nav.cerca(p,piso.espacioEn(...p)?.id) ?? v.p, r = rumboA(a,mira);
    if (!segundos) { v.p = a; v.rumbo = r; v.cabeceo = inclinacion; return Promise.resolve(); }
    return new Promise(fin => {
      viaje = {t:0,segundos,fin,de:v.p,a,rumbo:v.rumbo,gira:giro(v.rumbo,r),cabeceo:v.cabeceo};
    });
  }
  function avanzarViaje(dt) {
    const w = viaje; w.t = Math.min(1,w.t+dt/w.segundos);
    const k = w.t*w.t*(3-2*w.t);
    v.p = w.de.map((x,i)=>x+(w.a[i]-x)*k);
    v.rumbo = w.rumbo+w.gira*k; v.cabeceo = w.cabeceo+(inclinacion-w.cabeceo)*k;
    if (w.t===1) parar();
    return true;
  }
  function completarTramo() {
    v.p = meta;
    if (orientar) v.rumbo = rumboA(meta,orientar);
    v.cabeceo = inclinacion;
    parar();
  }
  function parada(i, aMano) {
    v.paso = limitar(i,0,recorrido().length-1);
    const s = actual = recorrido()[v.paso];
    const quieta = v.modo==='recorrido' && v.pausa && aMano;
    v.pausa = false; v.terminado=false; espera = 4;
    andar(s.en,s.mira);
    if (quieta) v.pausa = suelto = true;
  }
  function actualizar(dt) {
    if (viaje) return avanzarViaje(dt);
    if (v.modo === 'recorrido' && v.pausa && !suelto) return false;
    if (meta && (ruta?.length || orientar) && reducido()) { completarTramo(); return true; }
    if (ruta?.length) {
      const q = ruta[0], d = distancia(v.p,q);
      const girar = giro(v.rumbo,rumboA(v.p,q));
      const guiado = v.modo === 'recorrido' || !!orientar;
      const llegando = !!orientar && ruta.length===1 && d < 1; // en el último metro ya se mira a lo que se viene a ver, no a la pared de enfrente
      if (guiado && (d > .035 || llegando)) {
        v.rumbo += limitar(llegando ? giro(v.rumbo,rumboA(v.p,orientar)) : girar,-1.8*dt,1.8*dt);
        v.cabeceo += (inclinacion-v.cabeceo)*Math.min(1,dt*4);
      }
      const objetivo = guiado && !llegando && Math.abs(girar)>1 && d>.035 ? .15 : 1.45;
      velocidad += limitar(objetivo-velocidad,-5*dt,3*dt);
      const paso = Math.min(velocidad,ruta.length===1 ? Math.sqrt(5*d) : Infinity)*dt;
      const nueva = paso >= d ? q : v.p.map((x,i)=>x+(q[i]-x)*paso/d);
      v.p = nav.mover(v.p,nueva);
      if (distancia(v.p,nueva)>1e-5) { parar(); v.pausa=true; avisar('sinRuta'); return false; }
      if (paso >= d) ruta.shift();
      return true;
    }
    if (orientar) {
      const a = giro(v.rumbo,rumboA(v.p,orientar));
      v.rumbo += limitar(a,-1.6*dt,1.6*dt);
      if (Math.abs(a)>.002) return true;
      v.cabeceo = inclinacion;
      orientar = null;
      return true;
    }
    if (v.modo === 'recorrido') {
      if (v.pausa) return suelto = false;
      espera -= dt;
      if (espera <= 0) {
        if (v.paso===recorrido().length-1) v.pausa=v.terminado=true;
        else { parada(v.paso+1); return true; }
      }
      return false;
    }
    meta = null;
    if (v.modo !== 'paseo') return false;
    const k = (...codes) => Number(codes.some(c => v.teclas.has(c)));
    const x = v.palanca[0]+k('KeyD','ArrowRight')-k('KeyA','ArrowLeft');
    const y = v.palanca[1]+k('KeyW','ArrowUp')-k('KeyS','ArrowDown');
    const s = 1.55/Math.max(1,Math.hypot(x,y));
    const a = 1-Math.exp(-dt*11);
    lateral += (x*s-lateral)*a; frontal += (y*s-frontal)*a;
    if (!x && !y && Math.abs(frontal)+Math.abs(lateral)<.005) return false;
    const sin = Math.sin(v.rumbo), cos = Math.cos(v.rumbo);
    v.p = nav.mover(v.p,[v.p[0]+dt*(sin*frontal+cos*lateral),v.p[1]+dt*(sin*lateral-cos*frontal)]);
    return true;
  }
  function camara() {
    const o = v.orbita;
    return v.modo==='maqueta'
      ? {p:[...o.centro,0],rumbo:o.rumbo,cabeceo:o.cabeceo,distancia:o.distancia}
      : {p:[...v.p,OJOS],rumbo:v.rumbo,cabeceo:v.cabeceo};
  }
  function restaurar({modo,camara:c,muebles,paso}) {
    mueblesVisibles(muebles);
    saltar(c.p.slice(0,2));
    v.rumbo=c.rumbo; v.cabeceo=limitar(c.cabeceo,-1.5,1.5);
    if (modo==='maqueta') {
      Object.assign(v.orbita,{centro:c.p.slice(0,2),rumbo:c.rumbo,cabeceo:limitar(c.cabeceo,-1.56,-.1),
        zoom:limitar(v.orbita.base/(c.distancia||v.orbita.base),.48,6)});
      irA(modo);
    } else if (modo==='plano') irA(modo);
    else if (modo==='recorrido' && Number.isInteger(paso)) {
      v.modo=modo; parada(paso); v.pausa=true;
    }
  }
  return v;
}
