import { $, t, boton, identificador } from './interfaz.js';
import { cargar } from './modulos.js';
import { num } from '../nucleo/piso.js';

function superficies(piso) {
  const {filas,totalInterior,totalTabla} = piso.superficies();
  const fila = (nombre,a,b) => '<tr><th scope="row">'+nombre+'</th><td>'+num(a)+'</td><td>'+num(b)+'</td><td>'+
    (a-b>=.005?'+':'')+num(Math.abs(a-b)<.005?0:a-b)+'</td></tr>';
  return `<p class="precaucion">${t('fiabilidad')}</p>
    <table><caption>${t('comparacion')}</caption>
    <thead><tr>${['sala','modelo','tabla','diferencia'].map(k=>'<th>'+t(k)+'</th>').join('')}</tr></thead>
    <tbody>${filas.map(f=>fila(f.nombre,f.modelo,f.m2)+(f.nota?'<tr><td class="nota" colspan="4">'+f.nota+'</td></tr>':'')).join('')}</tbody>
    <tfoot>${fila(t('interior'),totalInterior,totalTabla)}</tfoot></table>
    <details><summary>${t('detalle')}</summary>
    ${piso.datos.espacios.map(e=>'<p>'+e.nombre+' · '+num(piso.areaEspacio(e.id))+' m²</p>').join('')}</details>
    <h2>${t('origen')}</h2>${Object.entries(piso.datos.fuentes).map(([id,f])=>
      '<p><strong class="'+id+'">'+f.nombre+'</strong> '+f.explica+'</p>').join('')}`;
}
const archivos = {dxf:['DXF','application/dxf'],pdf:['PDF','application/pdf'],glb:['GLB','model/gltf-binary']};

export async function crearPaneles({piso,visita,escena,medidas,entrar,estancias,sincronizar,avisar}) {
  const {proyecto} = piso.datos;
  const panel=$('panel'), contenido=$('contenido');
  const {crearAlmacen,montarPanelPropuestas} = await cargar('propuestas');
  let almacen;
  try { almacen=crearAlmacen(proyecto.id); }
  catch {
    const memoria = new Map();
    almacen=crearAlmacen(proyecto.id,{getItem:k=>memoria.get(k)??null,setItem:(k,v)=>memoria.set(k,v),removeItem:k=>memoria.delete(k)});
  }
  let vistas = [], propuestas, compartida, contador = 0;
  function verVista(vista) {
    visita.restaurar(vista); sincronizar(); panel.close();
  }
  function aplicar(p) {
    compartida = null;
    contador = p.vistas.length;
    medidas.reemplazar(p.medidas);
    vistas=structuredClone(p.vistas);
    if (vistas.length) verVista(vistas[0]);
    else { visita.irA('plano'); sincronizar(); panel.close(); }
  }
  function nuevaVista() {
    return {id:identificador(),nombre:t('tituloVista',{numero:++contador}),
      modo:visita.modo==='recorrido'?'paseo':visita.modo,camara:visita.camara(),muebles:visita.muebles};
  }
  function abrir(id) {
    $('titulo').textContent=t(id);
    contenido.replaceChildren();
    $('propuestas').hidden=id!=='propuestas';
    if (visita.modo==='recorrido') visita.pausa=true;
    if (id==='menu') {
      for (const k of ['medidas','superficies','propuestas','exportar','ayuda']) {
        const b=boton(t(k),k,()=>abrir(k)); b.id='abrir-'+k; contenido.append(b);
      }
    }
    if (id==='habitaciones') {
      for (const e of estancias) {
        const b=boton(e.nombre,null,()=>{panel.close();entrar(e);});
        const s=document.createElement('span'); s.className='cifra'; s.textContent=num(piso.areaEspacio(e.id))+' m²';
        b.dataset.espacio=e.id; b.append(s); contenido.append(b);
      }
    }
    if (id==='medidas') medidas.panel(contenido);
    if (id==='superficies') contenido.innerHTML=superficies(piso);
    if (id==='ayuda') {
      contenido.innerHTML=['Paseo','Maqueta','Plano','Recorrido','Medir'].map(k=>
        '<h2>'+t(k.toLowerCase())+'</h2><p>'+t('ayuda'+k)+'</p>').join('')+'<p class="precaucion">'+t('fiabilidad')+'</p>';
    }
    if (id==='propuestas') {
      propuestas ??= montarPanelPropuestas($('propuestas'),{
        almacen, capturar:()=>structuredClone({medidas:medidas.lista,vistas}), aplicar, nuevaVista
      });
      propuestas.refrescar();
      if (compartida) {
        const nombre = document.createElement('h2'), notas = document.createElement('p');
        nombre.textContent = compartida.nombre; notas.textContent = compartida.notas;
        contenido.append(nombre,notas);
      }
      if (vistas.length) {
        const titulo=document.createElement('h2'); titulo.textContent=t('vistaGuardada'); contenido.append(titulo);
        for (const v of vistas) contenido.append(boton(v.nombre,'ubicacion',()=>verVista(v)));
      }
    }
    if (id==='exportar') {
      contenido.innerHTML='<p class="precaucion">'+t('fiabilidad')+'</p>';
      for (const [tipo,[ext,mime]] of Object.entries(archivos)) {
        const b=boton(ext+' · '+t(tipo),'exportar',async()=>{
          const estado=document.createElement('p'); estado.role='status'; estado.textContent=t('generando');
          contenido.append(estado); b.disabled=true;
          try {
            const api=await cargar('exportar');
            if (!api) { estado.textContent=t('provisional'); return; }
            const opciones={muebles:visita.muebles,medidas:medidas.lista,nombre:proyecto.nombre};
            const datos=tipo==='glb' ? await api.exportarGLB(escena.paraExportar({muebles:visita.muebles}))
              : await api['exportar'+ext](piso,opciones);
            api.descargar(proyecto.id+'.'+tipo,datos,mime); estado.remove();
          } catch { estado.textContent=t('errorExportar'); }
          finally { b.disabled=false; }
        });
        contenido.append(b);
      }
    }
    if (!panel.open) panel.showModal();
    panel.scrollTop=0; $('cerrar').focus();
  }
  $('menu').onclick=()=>abrir('menu');
  $('lugar').onclick=()=>abrir('habitaciones');
  $('lista').onclick=()=>abrir('medidas');
  $('cerrar').onclick=()=>panel.close();
  panel.onclick=e=>{if(e.target===panel &&
    (e.clientX<panel.offsetLeft || e.clientY<panel.offsetTop || e.clientX>panel.offsetLeft+panel.offsetWidth || e.clientY>panel.offsetTop+panel.offsetHeight)) panel.close();};
  try {
    const p=almacen.desdeEnlace(location.href);
    if (p) { aplicar(p); compartida=p; abrir('propuestas'); }
  } catch { avisar('enlace'); }
}
