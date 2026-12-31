// Descargas que no tumban la escena: cada archivo se intenta tres veces y, si no llega, se sigue sin él (null) y quien lo pidió pone un sustituto.
export async function insistir(hacer, veces = 3, espera = 350) {
  for (let k = 1; ; k++) try { return await hacer(k); } catch (e) { if (k >= veces) throw e; await new Promise((r) => setTimeout(r, espera * k)); }
}

/** traer(ruta, leer): lo que devuelva leer(respuesta), o null. leer entra en los reintentos: un archivo cortado o estropeado cuenta como fallo. */
export function crearDescarga(raiz, { espera, alFaltar = (ruta) => console.warn(`No se pudo cargar ${ruta}: se usa un sustituto.`) } = {}) {
  return (ruta, leer) => insistir(async (k) => {
    const r = await fetch(raiz + ruta, k > 1 ? { cache: 'reload' } : {});
    if (!r.ok || r.headers.get('content-type')?.includes('text/html')) throw new Error(ruta);
    return leer(r);
  }, 3, espera).catch(() => { alFaltar(ruta); return null; });
}
