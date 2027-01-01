// Exportador GLB binario en metros a partir de un THREE.Group limpio de la escena.
// Carga GLTFExporter de three bajo demanda. Funciona en navegador y en pruebas Node.

/**
 * Exporta un THREE.Group a binario GLB (glTF 2.0 en metros).
 * Contrato: exportarGLB(grupo, { nombre, propuesta }) → Promise<ArrayBuffer>. El nombre y las notas de la propuesta van en el objeto raíz.
 */
export async function exportarGLB(grupo, { nombre, propuesta } = {}) {
  if (!grupo || typeof grupo !== 'object') {
    throw new Error('Se necesita un grupo 3D válido para exportar a GLB.');
  }
  const raiz = grupo;
  if (nombre || propuesta?.nombre) {
    grupo = raiz.clone(false);
    grupo.children = raiz.children;
    grupo.name = [nombre || raiz.name, propuesta?.nombre].filter(Boolean).join(' — ');
  }
  if (propuesta?.nombre) {
    Object.assign(grupo.userData, { propuesta: propuesta.nombre, notas: propuesta.notas ?? '' });
  }
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  const exportador = new GLTFExporter();

  // Compatibilidad con Node.js donde FileReader no existe globalmente
  const restaurarFileReader = instalarFileReaderSiFalta();
  try {
    const resultado = await exportador.parseAsync(grupo, {
      binary: true,
      onlyVisible: true,
    });
    if (resultado instanceof ArrayBuffer) return resultado;
    if (ArrayBuffer.isView(resultado)) {
      return resultado.buffer.slice(resultado.byteOffset, resultado.byteOffset + resultado.byteLength);
    }
    throw new Error('El exportador GLB no devolvió datos binarios.');
  } finally {
    restaurarFileReader();
  }
}

function instalarFileReaderSiFalta() {
  if (typeof globalThis.FileReader !== 'undefined') return () => {};
  class FileReaderMinimo {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then(
        (buf) => { this.result = buf; this.onloadend?.(); },
        (err) => { this.onerror?.(err); },
      );
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then(
        (buf) => {
          const b64 = Buffer.from(buf).toString('base64');
          this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
          this.onloadend?.();
        },
        (err) => { this.onerror?.(err); },
      );
    }
  }
  globalThis.FileReader = FileReaderMinimo;
  return () => { delete globalThis.FileReader; };
}
