import { textos } from '../../i18n/index.js';
export const crearAlmacen = () => ({ desdeEnlace:()=>null });
export function montarPanelPropuestas(el) {
  el.textContent = textos('visor')('provisional');
  return { refrescar(){}, destruir(){} };
}
