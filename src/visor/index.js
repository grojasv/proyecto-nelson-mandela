import * as T from 'three';
import './visor.css';
import { crearPiso } from '../nucleo/piso.js';
import { descargarEscena } from './carga.js';
import { cargar } from './modulos.js';
import { $, t, icono, modos, montarUI, crearAviso } from './interfaz.js';
import { crearVisita } from './visita.js';
import { crearCamara } from './camara.js';
import { centroInterior } from './geometria.js';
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
  const visita = crearVisita(piso,()=>reducir.matches,avisar);
  const {crearPlano} = await cargar('plano');
  const movil=matchMedia('(pointer:coarse), (max-width:740px), (max-height:500px)');
  const tope=()=>Math.min(devicePixelRatio,movil.matches?1.5:2);
  const mundo = new T.Scene();
  mundo.background = new T.Color(getComputedStyle(document.body).backgroundColor);
  let renderer, escena, ratio=tope();
  const hay3D=()=>!!escena;
  const calidad = (navigator.deviceMemory??8)<=4 || movil.matches ? 'media':'alta';
  function soloPlano(descarga=false) {
    escena?.destruir();
    escena=null;
    visita.irA('plano');
    document.body.classList.add('sin-3d');
    $('sin3d').firstElementChild.textContent=t(descarga?'sinDescarga':'webgl');
    $('reintentar').hidden=!descarga;
    $('sin3d').hidden=false;
    $('consejo').hidden=true;
  }
  async function prepararEscena() {
    try {
      escena=await descargarEscena(piso,renderer,calidad,visita.muebles);
    } catch {
      soloPlano(!renderer.getContext().isContextLost());
      return;
    }
    if (!escena) return soloPlano();
    mundo.add(escena.raiz);
    document.body.classList.remove('sin-3d');
    $('sin3d').hidden=true;
  }
  try {
    const contexto=canvas.getContext('webgl2',{antialias:true,alpha:false});
    if (contexto) {
      renderer = new T.WebGLRenderer({canvas,context:contexto,antialias:true});
      renderer.setPixelRatio(ratio); renderer.setSize(innerWidth,innerHeight,false);
    }
  } catch { renderer=null; }
  if (renderer) await prepararEscena();
  else soloPlano();
  const aviso=crearAviso(datos.exterior.aviso);
  const camara = crearCamara(piso,visita,()=>escena);
  const {situar,rotular,estancias} = capas(piso,camara,entrar);
  let foto, sucio=true, raf, ultimo, etiquetas=true, seleccionado;
  let previa, tiempo=0, cuadros=0;
  let estadoGuia, ubicacion, mobiliario, msPorFotograma=null, fotogramas=0;
  let historial, actualizandoMuebles;
  let renovar=true, muebles3D=visita.muebles;
  const matriz=new T.Matrix4(), proyeccion=new T.Matrix4();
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
    if (escena) {
      ratio=Math.min(ratio,tope());
      renderer.setPixelRatio(ratio);
      renderer.setSize(innerWidth,innerHeight,false);
      const arriba=$('lugar').getBoundingClientRect().bottom;
      const abajo=$('pie').querySelector('nav').getBoundingClientRect().top;
      camara.tamano(innerWidth,innerHeight,arriba,limpio?innerHeight:abajo);
      renovar=true;
    }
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
      const titulo = modo==='maqueta'?t('maqueta'):modo==='plano'?seleccionado?.nombre??t('planoLargo'):e?.nombre??t('casa');
      if (titulo!==ubicacion) {
        ubicacion=titulo; $('lugar').querySelector('span').textContent=titulo;
        $('lugar').title=titulo;
        $('lugar').setAttribute('aria-label',titulo+' · '+t(escena?'habitaciones':'superficies'));
      }
      if (modo!=='plano') {
        camara.actualizar(foto);
        if (!renderizar(dt,ahora)) return;
        if (!limpio) {
          aviso.mostrar(camara.exterior());
          if (!$('mini').hidden) situar(visita.p,visita.rumbo,e);
          if (!$('rotulos').hidden) rotular();
          medidas.dibujar();
        }
      }
    }
    if (cambio || (modo==='recorrido' && !visita.pausa)) raf ??= requestAnimationFrame(dibujar);
    else {
      ultimo=0;
      if (!foto) historial?.aplazar();
    }
  }
  function perderEscena() {
    if (!escena) return;
    soloPlano();
    sincronizar();
  }
  canvas.addEventListener('webglcontextlost',perderEscena);
  function renderizar(dt,ahora) {
    const c=camara.c;
    if (!renovar && matriz.equals(c.matrixWorld) && proyeccion.equals(c.projectionMatrix)) return true;
    renovar=false;
    matriz.copy(c.matrixWorld); proyeccion.copy(c.projectionMatrix);
    try {
      if (renderer.getPixelRatio()!==ratio) renderer.setPixelRatio(ratio);
      escena.actualizar(dt,c);
      renderer.render(mundo,c);
    } catch { perderEscena(); return false; }
    fotogramas++;
    // El siguiente refresco mide también la espera de la GPU, sin incluir
    // el tiempo que la cámara se quede quieta antes de otro gesto.
    requestAnimationFrame(fin=>{
      if (!escena || document.hidden || fin<=ahora) return;
      if (previa!==ahora) tiempo=cuadros=0;
      previa=fin;
      tiempo+=fin-ahora; cuadros++;
      msPorFotograma=tiempo/cuadros;
      if (tiempo>=1200) {
        if (msPorFotograma>20 && ratio>.75 && !limpio) {
          ratio=Math.max(.75,ratio*.82);
          renovar=true; repintar();
        }
        tiempo=cuadros=0;
      }
    });
    return true;
  }
  async function cambiarMuebles(actual,valor) {
    muebles3D=valor;
    $('muebles').disabled=true;
    const reloj=setTimeout(()=>$('cargandoMuebles').hidden=false,300);
    try {
      await actual.ponerMuebles(valor);
      renovar=true; repintar();
    } catch {
      if (actual===escena) await reintentar();
    } finally {
      clearTimeout(reloj);
      $('cargandoMuebles').hidden=true;
      $('muebles').disabled=false;
    }
  }
  async function reintentar() {
    $('carga').hidden=false;
    $('reintentar').disabled=true;
    const modo=escena?visita.modo:'paseo';
    escena?.destruir(); escena=null;
    visita.irA('plano');
    await prepararEscena();
    if (escena) {
      muebles3D=visita.muebles;
      visita.irA(modo);
      escena.modo(modo==='maqueta'?'maqueta':'dentro');
      escena.verTechos(modo!=='maqueta');
    }
    ubicacion=null;
    tamano(); sincronizar();
    $('reintentar').disabled=false;
    $('carga').hidden=true;
  }
  $('reintentar').onclick=reintentar;
  function normalizar() {
    if (foto) { foto=null; visita.mueblesVisibles(visita.muebles); }
  }
  function quitarConsejo() { $('consejo').hidden=true; }
  function sincronizar(conservarMedida=false) {
    const modo=visita.modo, enPlano=modo==='plano', maqueta=modo==='maqueta';
    const anterior=document.body.dataset.modo;
    if (anterior!==modo) { normalizar(); renovar=true; }
    document.body.dataset.modo=modo;
    if (anterior && anterior!==modo && !limpio && !reducir.matches) {
      $('visor').animate([{opacity:.25},{opacity:1}],{duration:320,easing:'ease-out'});
    }
    for (const k of modos) $(k).setAttribute('aria-pressed',String(modo===k));
    canvas.hidden=enPlano; $('plano2d').hidden=!enPlano;
    $('muebles').setAttribute('aria-pressed',String(visita.muebles));
    const cambioMuebles=mobiliario!==visita.muebles;
    if (cambioMuebles) {
      mobiliario=visita.muebles;
      renovar=true; plano.ponerMuebles(mobiliario);
    }
    if (escena) try {
      if (muebles3D!==mobiliario) actualizandoMuebles=cambiarMuebles(escena,mobiliario);
      if (!anterior || (anterior==='maqueta')!==maqueta) {
        escena.modo(maqueta?'maqueta':'dentro'); escena.verTechos(!maqueta);
      }
    } catch { perderEscena(); return; }
    if (modo==='recorrido' || (anterior && anterior!==modo && !conservarMedida)) medidas.activar(false);
    $('mini').hidden=$('palanca').hidden=modo!=='paseo'||medidas.activa;
    $('ajustes').hidden=!maqueta||medidas.activa;
    $('rotulos').hidden=!maqueta||medidas.activa||!etiquetas;
    $('guia').hidden=modo!=='recorrido';
    if (enPlano) {
      aviso.mostrar(false);
      medidas.dibujar();
      plano.ponerPosicion(!escena?null:{x:visita.p[0],y:visita.p[1],rumbo:visita.rumbo});
      if (anterior!==modo) plano.ajustar();
    }
    repintar();
  }
  function irA(modo) {
    if (!modos.includes(modo)) throw new RangeError(modo);
    if (!escena && modo!=='plano') return;
    quitarConsejo(); normalizar(); visita.irA(modo); sincronizar();
  }
  function entrar(e) {
    if (!escena) return;
    const parada=datos.recorrido.find(p=>p.espacio===e.id);
    const destino=parada?.en??centroInterior(e);
    // El distribuidor está en el tramo de entrada al salón, sin parada propia.
    const mira=parada?.mira ?? datos.recorrido.find(p=>p.espacio==='estar')?.en;
    quitarConsejo(); normalizar();
    if (visita.modo==='paseo') visita.andar(destino,mira);
    else visita.saltar(destino,mira);
    if (medidas.activa) medidas.cancelar();
    sincronizar(true);
  }
  function entrarPunto(p) {
    if (!escena) return;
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
  $('anterior').onclick=()=>{visita.parada(visita.paso-1,true); repintar();};
  $('siguiente').onclick=()=>{visita.parada(visita.paso+1,true); repintar();};
  $('pausa').onclick=()=>{
    if (visita.terminado) visita.parada(0);
    else visita.pausa=!visita.pausa;
    repintar();
  };
  controles({visita,camara,medidas,repintar,irA,entrarPunto,normalizar,quitarConsejo});
  tamano(); sincronizar();
  window.addEventListener('resize',tamano);
  reducir.addEventListener('change',()=>{
    if (reducir.matches) for (const animacion of $('visor').getAnimations()) animacion.cancel();
  });
  if (escena) try {
    const clave='visor-ayuda-'+id;
    $('consejo').hidden=limpio || !!localStorage.getItem(clave);
    if (!limpio) localStorage.setItem(clave,'1');
  } catch { $('consejo').hidden=limpio; }
  if (!limpio) historial=await crearPaneles({piso,visita,obtenerEscena:()=>escena,hay3D,medidas,entrar,estancias,sincronizar,quitarConsejo});
  await actualizandoMuebles;
  Object.assign(api,{
    modo:()=>visita.modo, irA,
    estado:()=>structuredClone({modo:visita.modo,espacio:piso.espacioEn(...visita.p)?.id,
      camara:foto??visita.camara(),muebles:visita.muebles,medidas:medidas.lista,paso:visita.paso,pausa:visita.pausa,ratio,msPorFotograma,fotogramas,hay3D:hay3D()}),
    ponerCamara(config) {
      if (!escena) return;
      irA('paseo'); foto=structuredClone(config); visita.p=foto.p.slice(0,2);
      visita.rumbo=Math.atan2(foto.R[2][0],-foto.R[2][1]); visita.cabeceo=Math.asin(foto.R[2][2]);
      camara.actualizar(foto); renderizar(0,performance.now());
    },
    medir:(a,b)=>piso.medir(a,b)
  });
  progreso.value=1;
  await new Promise(resolve=>requestAnimationFrame(resolve));
  $('carga').hidden=true;
}
