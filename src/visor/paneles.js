import { $, t, boton, identificador } from './interfaz.js';
import { crearHistorial } from './historial.js';
import { cargar } from './modulos.js';
import { textos } from '../i18n/index.js';
import { num, cmMargen } from '../nucleo/piso.js';
import { queCambia, rotuloVersion } from './version.js';
import { nombreReforma } from '../plano/reforma.js';

function superficies(piso) {
  const {filas,totalInterior,totalTabla} = piso.superficies();
  const margen = piso.datos.fuentes.plano.margen;
  const interior=piso.datos.espacios.filter(e=>!e.exterior), exterior=piso.datos.espacios.filter(e=>e.exterior);
  const uno=(nombre,m2)=>'<p>'+nombre+' · '+num(m2)+' m²</p>', linea=l=>l.map(e=>uno(e.nombre,piso.areaEspacio(e.id))).join('');
  const pasos=totalInterior-interior.reduce((s,e)=>s+piso.areaEspacio(e.id),0);
  const fila = (nombre,a,b) => '<tr><th scope="row">'+nombre+'</th><td>'+num(a)+'</td><td>'+(b?num(b):'—')+'</td><td>'+
    (a-b>=.005?'+':'')+num(Math.abs(a-b)<.005?0:a-b)+'</td></tr>';
  return `<p class="precaucion">${t('fiabilidad')}</p>
    <table><caption>${t('comparacion')}</caption>
    <thead><tr>${['sala','modelo','tabla','diferencia'].map(k=>'<th>'+t(k)+'</th>').join('')}</tr></thead>
    <tbody>${filas.map(f=>fila(f.nombre,f.modelo,f.m2)+(f.nota?'<tr><td class="nota" colspan="4">'+f.nota+'</td></tr>':'')).join('')}</tbody>
    <tfoot>${fila(t('interior'),totalInterior,totalTabla)}</tfoot></table>
    <details><summary>${t('detalle')}</summary>
    ${linea(interior)}${pasos>=.005?uno(t('pasos'),pasos):''}<h2>${t('fuera')}</h2>${linea(exterior)}</details>
    <h2>${t('origen')}</h2>${Object.entries(piso.datos.fuentes).map(([id,f])=>
      '<p><strong class="'+id+'">'+f.nombre+'</strong> '+f.explica+(f.margen?' '+t('margen',{cm:cmMargen(f.margen)})+'.':'')+'</p>').join('')}
    <p>${t('margenDos',{punto:cmMargen(margen),distancia:cmMargen(Math.hypot(margen,margen))})}</p>`;
}
const tp=textos('propuestas');
const archivos = {dxf:['DXF','application/dxf'],pdf:['PDF','application/pdf'],glb:['GLB','model/gltf-binary']};

export async function crearPaneles({piso,visita,obtenerEscena,hay3D,medidas,entrar,estancias,sincronizar,quitarConsejo,version,elegirVersion}) {
  const {proyecto} = piso.datos;
  const panel=$('panel'), contenido=$('contenido');
  const {crearAlmacen,montarPanelPropuestas} = await cargar('propuestas');
  const almacen=crearAlmacen(proyecto.id);
  let vistas = [], propuestas, compartida, recibidas, guardada, origen, contador = 0, dejado = history.state?.dejado;
  const activa=()=>propuestas?.activa;
  const historial=crearHistorial(visita,medidas,activa,abrir,version.direccion);
  // Si se elige otra propuesta o el borrador desde un enlace, la dirección
  // debe dejar de apuntar a la recibida, también al cerrar el panel.
  function desvincularEnlace() {
    if (!compartida) return;
    const limpiar=()=>history.replaceState(history.state,'',location.pathname+location.search);
    if (history.state?.panel) window.addEventListener('popstate',limpiar,{once:true});
    else limpiar();
    compartida=null;
  }
  /** Quien cambia de versión a mano deja atrás el enlace con el que llegó: al recargar manda lo que eligió. */
  function dejarEnlace() {
    if (!new URLSearchParams(location.hash.slice(1)).has('p')) return;
    dejado=location.hash;
    // Se apunta cuál era: al volver atrás puede quedar una entrada que aún lo lleve, también después de recargar.
    history.replaceState({...history.state,dejado},'',location.pathname+location.search);
  }
  // Con una propuesta recibida, sus medidas son de su versión; en las demás, el borrador de cada una.
  const deRecibida=()=>!!compartida && version.igual(compartida.reforma);
  function editor() {
    propuestas ??= montarPanelPropuestas($('propuestas'),{
      almacen, capturar:()=>structuredClone({medidas:medidas.lista,vistas,reforma:version.dato}), aplicar, nuevaVista,
      alActivar(p) {
        vistas=p?.vistas ?? [];
        if (p) desvincularEnlace();
        historial.recordar();
      }
    });
    return propuestas;
  }
  function borrador() {
    propuestas?.destruir(); propuestas=null;
    compartida=null; vistas=[]; contador=0;
    medidas.reemplazar(almacen.leerBorrador(version.actual));
  }
  // Una propuesta abierta se queda con sus medidas aunque se mire en la otra versión; el borrador, no.
  historial.alCambiarVersion=()=>{
    if (!activa()) medidas.reemplazar(deRecibida() ? recibidas : almacen.leerBorrador(version.actual));
    historial.recordar();
    if (panel.open && history.state?.panel==='cambia' && version.variante) { contenido.replaceChildren(); queCambia(contenido,piso.datos.reforma); }
  };
  medidas.alCambiar=lista=>{
    if (activa()) historial.aplazar();
    else if (deRecibida()) recibidas=lista;
    else almacen.guardarBorrador(lista,version.actual);
  };
  function verVista(vista) {
    elegirVersion(vista.reforma);
    if (hay3D()) visita.restaurar(vista);
    else { visita.mueblesVisibles(vista.muebles); visita.irA('plano'); }
    sincronizar(); historial.cerrar();
  }
  function aplicar(p) {
    compartida = null; guardada=false;
    contador = p.vistas.length;
    elegirVersion(p.reforma);
    medidas.reemplazar(p.medidas);
    vistas=structuredClone(p.vistas);
    if (vistas.length) verVista(vistas[0]);
    else { visita.irA('plano'); sincronizar(); historial.cerrar(); }
  }
  function nuevaVista() {
    return {id:identificador(),nombre:t('tituloVista',{numero:++contador}),
      modo:visita.modo==='recorrido'?'paseo':visita.modo,camara:visita.camara(),muebles:visita.muebles,...(version.dato && {reforma:version.dato})};
  }
  function recibida() {
    const p=compartida;
    const nombre=document.createElement('h2'), notas=document.createElement('p'), resumen=document.createElement('p');
    nombre.textContent=p.nombre;
    notas.textContent=p.notas;
    notas.className='notas';
    const n=p.medidas.length, v=p.vistas.length;
    resumen.textContent=tp(n===1?'lista.medidaUna':'lista.medidas',{n})+' · '+tp(v===1?'lista.vistaUna':'lista.vistas',{n:v});
    resumen.className='precaucion';
    const estado=document.createElement('p');
    estado.role='status';
    const guardar=boton(t('guardarCopia'),'propuestas',()=>{
      try {
        let id;
        do { id=identificador(); } while (almacen.leer(id));
        almacen.guardar({...p,id,creada:new Date().toISOString()});
        guardada=true; guardar.hidden=true;
        estado.textContent=t('guardada');
        gestionar.focus();
      } catch { estado.textContent=t('errorGuardar'); }
    });
    guardar.id='guardar-copia';
    guardar.hidden=!!guardada;
    if (guardada) estado.textContent=t('guardada');
    const gestionar=boton(t('misPropuestas'),'derecha',()=>abrir('propuestas'));
    contenido.append(nombre,rotuloVersion(piso),resumen,guardar,estado);
    if (p.notas) contenido.append(notas);
    if (!hay3D() && p.vistas.some(v=>v.modo!=='plano')) {
      const aviso=document.createElement('p'); aviso.textContent=t('soloPlano'); contenido.append(aviso);
    }
    contenido.append(gestionar);
  }
  function abrir(id,disparador) {
    if (id==='cambia' && !version.variante || id==='recibida' && !compartida) id='menu'; // se vuelve a un panel que ya no toca
    if (!panel.open) origen=disparador??$('menu');
    $('titulo').textContent=t(id);
    contenido.replaceChildren();
    $('propuestas').hidden=id!=='propuestas';
    if (visita.modo==='recorrido') visita.pausa=true;
    else visita.parar();
    if (id==='menu') {
      for (const k of ['medidas','superficies','propuestas','exportar','ayuda']) {
        const b=boton(t(k),k,()=>abrir(k==='propuestas' && compartida && !guardada?'recibida':k)); b.id='abrir-'+k; contenido.append(b);
      }
      contenido.append(boton(t('otrasViviendas'),'casas',()=>{ location.href=import.meta.env.BASE_URL; }));
    }
    if (id==='habitaciones') {
      const donde=piso.espacioEn(...visita.p), aqui=donde?.parteDe ?? donde?.id;
      for (const e of estancias) {
        const b=boton(e.nombre,null,()=>{historial.cerrar();entrar(e);});
        const s=document.createElement('span'); s.className='cifra'; s.textContent=num(piso.superficie(e.id))+' m²';
        if (visita.modo!=='plano' && visita.modo!=='maqueta' && e.id===aqui) b.setAttribute('aria-current','location');
        b.dataset.espacio=e.id; b.append(s); contenido.append(b);
      }
    }
    if (id==='cambia') queCambia(contenido,piso.datos.reforma);
    if (id==='medidas') {
      const caja=document.createElement('div'); contenido.append(caja);
      medidas.panel(caja,!(activa() || deRecibida()));
    }
    if (id==='superficies') contenido.innerHTML=superficies(piso);
    if (['medidas','superficies'].includes(id)) contenido.prepend(rotuloVersion(piso));
    if (id==='ayuda') {
      contenido.innerHTML=['Paseo','Maqueta','Plano','Recorrido','Medir'].map(k=>
        '<h2>'+t(k.toLowerCase())+'</h2><p>'+t('ayuda'+k)+'</p>').join('')+'<p class="precaucion">'+t('fiabilidad')+'</p>';
    }
    if (id==='recibida') recibida();
    if (id==='propuestas') {
      if (compartida) contenido.append(boton(t('recibida'),'propuestas',()=>abrir('recibida')));
      editor().refrescar();
      if (activa() || compartida) contenido.append(boton(t('volverBorrador'),'medidas',()=>{
        desvincularEnlace(); borrador(); abrir('medidas');
      }));
    }
    if (id==='recibida' || id==='propuestas') {
      if (vistas.length) {
        const titulo=document.createElement('h2'); titulo.textContent=t('vistaGuardada'); contenido.append(titulo);
        for (const [i,v] of vistas.entries()) {
          const b=boton(v.nombre||t('tituloVista',{numero:i+1}),'ubicacion',()=>verVista(v));
          b.disabled=!hay3D() && v.modo!=='plano';
          contenido.append(b);
        }
      }
    }
    if (id==='exportar') {
      contenido.innerHTML='<p class="precaucion">'+t('fiabilidad')+'</p>';
      contenido.prepend(rotuloVersion(piso));
      for (const [tipo,[ext,mime]] of Object.entries(archivos)) {
        if (tipo==='glb' && !hay3D()) continue;
        const b=boton(ext+' · '+t(tipo),'exportar',async()=>{
          const estado=document.createElement('p'); estado.role='status'; estado.textContent=t('generando');
          contenido.append(estado); b.disabled=true;
          try {
            const api=await cargar('exportar');
            if (!api) { estado.textContent=t('provisional'); return; }
            const opciones={muebles:visita.muebles,medidas:medidas.lista,nombre:proyecto.nombre,propuesta:activa() ?? (deRecibida() ? compartida : null)};
            const datos=tipo==='glb' ? await api.exportarGLB(obtenerEscena().paraExportar({muebles:visita.muebles}),opciones)
              : await api['exportar'+ext](piso,opciones);
            api.descargar(api.nombreArchivo(proyecto.id,[nombreReforma(piso),opciones.propuesta?.nombre].filter(Boolean).join(' '))+'.'+tipo,datos,mime); estado.remove();
          } catch { estado.textContent=t('errorExportar'); }
          finally { b.disabled=false; }
        });
        contenido.append(b);
      }
    }
    if (id==='enlace') {
      $('titulo').textContent=t('propuestas');
      contenido.textContent=t('enlace');
    }
    historial.mostrar(id);
    if (!panel.open) panel.showModal();
    panel.scrollTop=0; $('cerrar').focus();
  }
  for (const id of ['menu','lista']) $(id).setAttribute('aria-haspopup','dialog');
  $('menu').onclick=()=>abrir('menu',$('menu'));
  $('lugar').onclick=()=>abrir(hay3D()?'habitaciones':'superficies',$('lugar'));
  $('cambia').onclick=()=>abrir('cambia',$('cambia'));
  $('lista').onclick=()=>abrir('medidas',$('lista'));
  panel.onclose=()=>{
    if (!panel.open) (origen?.getClientRects().length?origen:$('menu')).focus();
  };
  panel.oncancel=e=>{e.preventDefault(); historial.cerrar();};
  $('cerrar').onclick=historial.cerrar;
  panel.onclick=e=>{if(e.target===panel &&
    (e.clientX<panel.offsetLeft || e.clientY<panel.offsetTop || e.clientX>panel.offsetLeft+panel.offsetWidth || e.clientY>panel.offsetTop+panel.offsetHeight)) historial.cerrar();};
  function leerEnlace() {
    if (!new URLSearchParams(location.hash.slice(1)).has('p')) {
      borrador();
      return;
    }
    quitarConsejo(); dejado=undefined;
    let p;
    try { p=almacen.desdeEnlace(location.href); }
    catch { p=null; }
    if (!p) { abrir('enlace'); return; }
    // Al abrir otro enlace en la misma pestaña, desvincular el editor anterior.
    propuestas?.destruir(); propuestas=null;
    aplicar(p); compartida=p; recibidas=p.medidas; abrir('recibida');
  }
  // Al volver atrás a una entrada que aún lleva el enlace dejado, se limpia en vez de abrirlo otra vez.
  const esDejado=hash=>!!dejado && hash===dejado && !!history.state?.visor;
  window.addEventListener('popstate',()=>{ if (esDejado(location.hash)) dejarEnlace(); });
  window.addEventListener('hashchange',e=>{ if (!esDejado(new URL(e.newURL).hash)) leerEnlace(); });
  const {visor:v,panel:seccion}=history.state ?? {};
  if (new URLSearchParams(location.hash.slice(1)).has('p')) leerEnlace();
  else {
    const p=almacen.leer(v?.propuesta);
    if (p) {
      editor().seleccionar(p);
      medidas.reemplazar(p.cambiada===v.version ? v.medidas : p.medidas);
      contador=p.vistas.length;
    } else borrador();
    if (v) {
      quitarConsejo();
      if (hay3D()) visita.restaurar(v);
      else visita.mueblesVisibles(v.muebles);
      $('direccion').value=v.direccion;
      sincronizar();
      if (v.medir) { medidas.activar(true); sincronizar(); }
      if (seccion) abrir(seccion);
    }
  }
  return {...historial,dejarEnlace,alCambiarVersion:()=>historial.alCambiarVersion()};
}
