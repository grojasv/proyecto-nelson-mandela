import { cargar } from './modulos.js';
import { $, t } from './interfaz.js';

const esperar = ms => new Promise(resolve=>setTimeout(resolve,ms));

// Una descarga de luz puede fallar también en ponerMuebles. La escena guarda
// esa promesa, así que para repetir la descarga hay que crear una nueva.
export async function descargarEscena(piso,renderer,calidad,muebles,comunes) {
  const progreso=$('carga').querySelector('progress');
  const mensaje=$('carga').querySelector('span');
  let intento=0;
  while (!renderer.getContext().isContextLost()) {
    let escena;
    const actual=++intento;
    try {
      mensaje.textContent=t(actual===1?'cargar':'reintentando');
      progreso.value=.15;
      const {crearEscena}=await cargar('escena');
      escena=await crearEscena(piso,{renderer,calidad,comunes,alProgresar:p=>{
        if (intento===actual) progreso.value=.15+.75*p;
      }});
      mensaje.textContent=t('cargarMuebles');
      await escena.ponerMuebles(muebles);
      if (!renderer.getContext().isContextLost()) return escena;
      escena.destruir();
    } catch (error) {
      escena?.destruir();
      if (actual===3) throw error;
      await esperar(350*actual);
    }
  }
  return null;
}
