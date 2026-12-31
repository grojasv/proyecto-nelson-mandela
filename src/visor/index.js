import * as T from 'three';
import './visor.css';
import { crearPiso } from '../nucleo/piso.js';
import { cargar } from './modulos.js';
import { $, t, icono, modos, montarUI } from './interfaz.js';
import { crearVisita } from './visita.js';
import { crearCamara } from './camara.js';
import { limites } from './geometria.js';
import { controles } from './controles.js';
import { capas } from './capas.js';
import { crearMedidas } from './medidas.js';
import { crearPaneles } from './paneles.js';

const limpio = new URLSearchParams(location.search).has('limpio');
const reducir = matchMedia('(prefers-reduced-motion: reduce)');
const proyectos = import.meta.glob('../../proyectos/*/piso.json',{import:'default'});
const id = location.pathname.split('/').filter(k=>k && k!=='index.html').at(-1);
const api = window.visor = {};
api.listo = preparar().catch(error=>{
  const carga = $('carga') ?? document.body;
  carga.textContent=t('fallo');
  throw error;
});

async function preparar() {
  const datos = await proyectos['../../proyectos/'+id+'/piso.json']();
  const piso = crearPiso(datos);
  const avisar = montarUI(datos,limpio);
  const canvas = $('vista'), progreso = $('carga').querySelector('progress');
  const contexto = canvas.getContext('webgl2',{antialias:true,alpha:false});
  function sinWebGL() { $('carga').hidden=false; $('carga').textContent=t('webgl'); }
  if (!contexto) { sinWebGL(); return; }
  canvas.addEventListener('webglcontextlost',sinWebGL);
  canvas.addEventListener('webglcontextrestored',()=>location.reload());
  const renderer = new T.WebGLRenderer({canvas,context:contexto,antialias:true});
  const calidad = (navigator.deviceMemory??8)<=4 || matchMedia('(pointer:coarse)').matches ? 'media':'alta';
  const mundo = new T.Scene();
  mundo.background = new T.Color(getComputedStyle(document.body).backgroundColor);
  const visita = crearVisita(piso,()=>reducir.matches,avisar);
  const [{crearEscena},{crearPlano}] = await Promise.all([cargar('escena'),cargar('plano')]);
  progreso.value=.15;
  let ratio=Math.min(2,devicePixelRatio);
  renderer.setPixelRatio(ratio); renderer.setSize(innerWidth,innerHeight,false);
  const escena = await crearEscena(piso,{renderer,calidad,alProgresar:p=>progreso.value=.15+.75*p});
  mundo.add(escena.raiz);
  const camara = crearCamara(piso,visita,escena);
  const {situar,rotular,estancias} = capas(piso,camara,entrar);
  let foto, sucio=true, raf, ultimo, previa, tiempo=0, cuadros=0, etiquetas=true, seleccionado;
  let estadoGuia, ubicacion, mobiliario;
  const plano = crearPlano($('plano2d'),piso,{
    alTocarEspacio(id,p) {
      seleccionado=piso.espacio.get(id);
      if (medidas.activa && medidas.entre() && seleccionado) {
        medidas.paredPlano(p);
      }
      repintar();
    },
    alIrA:entrarPunto, alMedir:(a,b)=>medidas.desdePlano(a,b)
  });
  const medidas = crearMedidas(piso,camara,plano,avisar,repintar);
  function repintar() {
    sucio=true;
    raf ??= requestAnimationFrame(dibujar);
  }
  function tamano() {
    renderer.setSize(innerWidth,innerHeight,false);
    camara.tamano(innerWidth,innerHeight);
    if (visita.modo==='plano') plano.ajustar();
    repintar();
  }
  function mostrarGuia() {
    const {paso,pausa} = visita;
    const final=paso===datos.recorrido.length-1;
    const estado=paso+'-'+pausa+'-'+visita.terminado+'-'+visita.enCamino;
    if (estado===estadoGuia) return;
    estadoGuia=estado;
    $('guia').querySelector('small').textContent=(paso+1)+' / '+datos.recorrido.length;
    const destino=datos.recorrido[paso];
    $('guia').querySelector('span').textContent=visita.enCamino
      ? t('hacia',{estancia:piso.espacio.get(destino.espacio).nombre}) : destino.texto;
    $('anterior').disabled=!paso; $('siguiente').disabled=final;
    const nombre=pausa?(visita.terminado?'repetir':'continuar'):'pausa';
    $('pausa').innerHTML=icono(nombre); $('pausa').setAttribute('aria-label',t(nombre));
    $('pausa').title=t(nombre);
  }
  function dibujar(ahora) {
    raf=null;
    const dt=Math.min(.08,ultimo ? (ahora-ultimo)/1000 : 1/60);
    ultimo=ahora;
    const cambio = !foto && visita.actualizar(dt);
    const modo=visita.modo;
    if (modo==='recorrido') mostrarGuia();
    if (sucio || cambio) {
      sucio=false;
      const e = piso.espacioEn(...visita.p);
      const titulo = modo==='maqueta'?t('maquetaLarga'):modo==='plano'?seleccionado?.nombre??t('planoLargo'):e?.nombre??t('casa');
      if (titulo!==ubicacion) {
        ubicacion=titulo; $('lugar').querySelector('span').textContent=titulo;
        $('lugar').title=titulo;
      }
      if (modo!=='plano') {
        camara.actualizar(foto);
        escena.actualizar(dt,camara.c);
        renderer.render(mundo,camara.c);
        if (!limpio) {
          $('aviso').hidden=!camara.exterior();
          if (!$('mini').hidden) situar(visita.p,visita.rumbo,e);
          if (!$('rotulos').hidden) rotular();
          medidas.dibujar();
        }
        // Solo contamos fotogramas consecutivos durante el movimiento.
        if (previa && ahora-previa<200 && ratio>.75 && cambio && !limpio) {
          tiempo+=ahora-previa; cuadros++;
          if (tiempo>1200) {
            if (cuadros*1000/tiempo<50) {
              ratio=Math.max(.75,ratio*.82); renderer.setPixelRatio(ratio);
              repintar();
            }
            tiempo=cuadros=0;
          }
        }
        previa=ahora;
      }
    }
    if (cambio || (modo==='recorrido' && !visita.pausa)) raf ??= requestAnimationFrame(dibujar);
    else { ultimo=0; previa=0; }
  }
  function normalizar() {
    if (foto) { foto=null; visita.mueblesVisibles(visita.muebles); }
  }
  function quitarConsejo() { $('consejo').hidden=true; }
  function sincronizar() {
    const modo=visita.modo, enPlano=modo==='plano', maqueta=modo==='maqueta';
    const anterior=document.body.dataset.modo;
    if (anterior!==modo) normalizar();
    document.body.dataset.modo=modo;
    if (anterior && anterior!==modo && !limpio && !reducir.matches) {
      $('visor').animate([{opacity:.25},{opacity:1}],{duration:320,easing:'ease-out'});
    }
    for (const k of modos) $(k).setAttribute('aria-pressed',String(modo===k));
    canvas.hidden=enPlano; $('plano2d').hidden=!enPlano;
    $('muebles').setAttribute('aria-pressed',String(visita.muebles));
    if (mobiliario!==visita.muebles) {
      mobiliario=visita.muebles;
      escena.ponerMuebles(mobiliario); plano.ponerMuebles(mobiliario);
    }
    if (!anterior || (anterior==='maqueta')!==maqueta) {
      escena.modo(maqueta?'maqueta':'dentro'); escena.verTechos(!maqueta);
    }
    if (modo==='recorrido' || (anterior && anterior!==modo)) medidas.activar(false);
    $('mini').hidden=$('palanca').hidden=modo!=='paseo'||medidas.activa;
    $('ajustes').hidden=!maqueta||medidas.activa;
    $('rotulos').hidden=!maqueta||medidas.activa||!etiquetas;
    $('guia').hidden=modo!=='recorrido';
    if (enPlano) {
      $('aviso').hidden=true;
      medidas.dibujar();
      plano.ponerPosicion({x:visita.p[0],y:visita.p[1],rumbo:visita.rumbo});
      if (anterior!==modo) plano.ajustar();
    }
    repintar();
  }
  function irA(modo) {
    if (!modos.includes(modo)) throw new RangeError(modo);
    quitarConsejo(); normalizar(); visita.irA(modo); sincronizar();
  }
  function entrar(e) {
    const parada=datos.recorrido.find(p=>p.espacio===e.id);
    const destino=parada?.en??limites(e.poligono).centro;
    quitarConsejo(); normalizar();
    if (visita.modo==='paseo') {
      medidas.activar(false); visita.andar(destino,parada?.mira);
    } else visita.saltar(destino,parada?.mira);
    sincronizar();
  }
  function entrarPunto(p) {
    const e=piso.espacioEn(...p);
    if (!e) return;
    const parada=datos.recorrido.find(q=>q.espacio===e.id);
    visita.saltar(p,parada?.mira); sincronizar();
  }
  for (const k of modos) $(k).onclick=()=>irA(k);
  $('muebles').onclick=()=>{visita.mueblesVisibles(!visita.muebles); sincronizar();};
  $('medir').onclick=()=>{
    quitarConsejo();
    if (visita.modo==='recorrido') irA('paseo');
    medidas.activar(!medidas.activa); sincronizar();
    if (visita.modo==='plano') plano.ajustar();
  };
  $('entendido').onclick=quitarConsejo;
  $('centrar').onclick=()=>{camara.centrar();repintar();};
  $('etiquetas').onclick=()=>{
    etiquetas=!etiquetas;
    $('etiquetas').setAttribute('aria-label',t(etiquetas?'ocultar':'mostrar'));
    $('etiquetas').title=t(etiquetas?'ocultar':'mostrar'); sincronizar();
  };
  $('plegar').setAttribute('aria-expanded','true');
  $('plegar').onclick=()=>{
    const plegado=$('mini').classList.toggle('plegado');
    $('plegar').setAttribute('aria-expanded',String(!plegado));
    $('plegar').setAttribute('aria-label',t(plegado?'desplegar':'plegar'));
    $('plegar').title=t(plegado?'desplegar':'plegar');
  };
  $('anterior').onclick=()=>{visita.parada(visita.paso-1); repintar();};
  $('siguiente').onclick=()=>{visita.parada(visita.paso+1); repintar();};
  $('pausa').onclick=()=>{
    if (visita.terminado) visita.parada(0);
    else visita.pausa=!visita.pausa;
    repintar();
  };
  controles({visita,camara,medidas,repintar,irA,entrarPunto,normalizar,quitarConsejo});
  tamano(); sincronizar();
  window.addEventListener('resize',tamano);
  try {
    const clave='visor-ayuda-'+id;
    $('consejo').hidden=limpio || !!localStorage.getItem(clave);
    if (!limpio) localStorage.setItem(clave,'1');
  } catch { $('consejo').hidden=limpio; }
  if (!limpio) await crearPaneles({piso,visita,escena,medidas,entrar,estancias,sincronizar,avisar});
  Object.assign(api,{
    modo:()=>visita.modo, irA,
    estado:()=>structuredClone({modo:visita.modo,espacio:piso.espacioEn(...visita.p)?.id,
      camara:foto??visita.camara(),muebles:visita.muebles,medidas:medidas.lista,paso:visita.paso,pausa:visita.pausa,ratio}),
    ponerCamara(config) {
      irA('paseo'); foto=structuredClone(config); visita.p=foto.p.slice(0,2);
      visita.rumbo=Math.atan2(foto.R[2][0],-foto.R[2][1]); visita.cabeceo=Math.asin(foto.R[2][2]);
      camara.actualizar(foto); escena.actualizar(0,camara.c); renderer.render(mundo,camara.c);
    },
    medir:(a,b)=>piso.medir(a,b)
  });
  progreso.value=1;
  await new Promise(resolve=>requestAnimationFrame(resolve));
  $('carga').hidden=true;
}
