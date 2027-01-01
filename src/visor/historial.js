import { $ } from './interfaz.js';

// Una entrada por panel, aunque se navegue por varias secciones del menú.
// Al cerrar con la X se consume la misma entrada que con Atrás.
export function crearHistorial(visita, medidas, activa, abrir, direccion) {
  const panel=$('panel');
  const ficha=$('plano2d').querySelector('.pl-ficha');
  const hayFicha=()=>visita.modo==='plano' && ficha && !ficha.hidden;
  let reloj;
  function aplazar() {
    clearTimeout(reloj);
    reloj=setTimeout(recordar,350);
  }
  function recordar() {
    clearTimeout(reloj);
    const p=activa();
    const vista={modo:visita.modo,camara:visita.camara(),muebles:visita.muebles,
      paso:visita.paso, propuesta:p?.id, medir:medidas.activa, direccion:$('direccion').value};
    // Los cambios de una propuesta abierta solo se recuperan en esta entrada.
    // Nunca se actualiza la copia guardada sin pulsar «Guardar cambios».
    if (p) {
      vista.version=p.cambiada;
      vista.medidas=medidas.lista;
    }
    history.replaceState({...history.state,visor:vista},'',direccion());
  }
  function mostrar(id) {
    recordar();
    const estado={...history.state,panel:id};
    if (history.state.panel) history.replaceState(estado,'');
    else history.pushState(estado,'');
  }
  function cerrar() {
    if (!panel.open) return;
    if (history.state?.panel) history.back();
    else panel.close();
  }
  function vigilarFicha() {
    if (panel.open || history.state?.panel) return;
    if (hayFicha() && !history.state?.ficha) {
      recordar();
      history.pushState({...history.state,ficha:true},'');
    } else if (!hayFicha() && history.state?.ficha) history.back();
  }
  if (ficha) {
    const observador=new MutationObserver(vigilarFicha);
    observador.observe(ficha,{attributes:true,attributeFilter:['hidden']});
    observador.observe(document.body,{attributes:true,attributeFilter:['data-modo']});
  }
  window.addEventListener('popstate',()=>{
    if (history.state?.panel) abrir(history.state.panel);
    else if (panel.open) panel.close();
    if (!history.state?.ficha && hayFicha()) ficha.querySelector('.pl-ficha-cerrar')?.click();
    recordar();
  });
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) recordar(); });
  window.addEventListener('pagehide',recordar);
  return {mostrar,cerrar,recordar,aplazar};
}
