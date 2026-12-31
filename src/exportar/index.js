// Punto de entrada de exportaciones (DXF, PDF vectorial 1:50, GLB y descarga).
// Contrato: exportarDXF(piso, { muebles, medidas, nombre, propuesta }) → string
//           exportarPDF(piso, { muebles, medidas, nombre, propuesta }) → Uint8Array
//           exportarGLB(grupo, { nombre, propuesta }) → Promise<ArrayBuffer>
//           descargar(nombre, datos, tipo)
export { exportarDXF } from './dxf.js';
export { exportarPDF } from './pdf.js';
export { exportarGLB } from './glb.js';

/** «nelson-mandela-reforma-salon»: sin tildes ni signos, para que ningún sistema lo cambie. */
export function nombreArchivo(id, propuesta = '') {
  const limpio = propuesta.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60).replace(/^-+|-+$/g, '');
  return limpio ? `${id}-${limpio}` : id;
}

/** Dispara la descarga de un archivo generado en el navegador. */
export function descargar(nombre, datos, tipo = 'application/octet-stream') {
  if (typeof document === 'undefined') {
    throw new Error('descargar() requiere un entorno de navegador.');
  }
  const blob = datos instanceof Blob ? datos : new Blob([datos], { type: tipo });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = String(nombre || 'archivo').replace(/[/\\:*?"<>|]/g, '-');
  enlace.rel = 'noopener';
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
