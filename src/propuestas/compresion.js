// Compresión síncrona LZSS sobre UTF-8 + Base64URL para compartir propuestas en el fragmento # de la URL.
// Sin dependencias externas ni peticiones de red; funciona igual en navegador y en Node.

const MAX_VENTANA = 4095;
const MIN_COINC = 3;
const MAX_COINC = 18;
const MAX_SALIDA = 256 * 1024; // 256 KB tope anti-bomba al descomprimir

const encUtf8 = new TextEncoder();
const decUtf8 = new TextDecoder('utf-8', { fatal: true });

/** Comprime un Uint8Array con LZSS (cabecera 0x01 si comprime, 0x00 si va en crudo). */
export function comprimirBytes(entrada) {
  const n = entrada.length;
  const out = [1];
  let i = 0;

  while (i < n) {
    const posFlag = out.length;
    out.push(0);
    let flags = 0;

    for (let bit = 0; bit < 8 && i < n; bit++) {
      let mejorLen = 0;
      let mejorDist = 0;
      const inicioVentana = Math.max(0, i - MAX_VENTANA);
      const maxLen = Math.min(MAX_COINC, n - i);

      if (maxLen >= MIN_COINC) {
        const b0 = entrada[i], b1 = entrada[i + 1], b2 = entrada[i + 2];
        for (let j = i - 1; j >= inicioVentana; j--) {
          if (entrada[j] !== b0 || entrada[j + 1] !== b1 || entrada[j + 2] !== b2) continue;
          let len = 3;
          while (len < maxLen && entrada[j + len] === entrada[i + len]) len++;
          if (len > mejorLen) {
            mejorLen = len;
            mejorDist = i - j;
            if (len === maxLen) break;
          }
        }
      }

      if (mejorLen >= MIN_COINC) {
        flags |= (1 << bit);
        const d = mejorDist - 1;
        out.push(d & 0xFF, ((d >> 8) << 4) | (mejorLen - MIN_COINC));
        i += mejorLen;
      } else {
        out.push(entrada[i++]);
      }
    }
    out[posFlag] = flags;
  }

  if (out.length >= n + 1) {
    const crudo = new Uint8Array(n + 1);
    crudo[0] = 0;
    crudo.set(entrada, 1);
    return crudo;
  }
  return new Uint8Array(out);
}

/** Descomprime bytes producidos por comprimirBytes; lanza Error si el flujo está truncado o es abusivo. */
export function descomprimirBytes(datos) {
  if (!(datos instanceof Uint8Array) || datos.length < 1) throw new Error('Flujo vacío');
  const modo = datos[0];
  if (modo === 0) {
    if (datos.length - 1 > MAX_SALIDA) throw new Error('Tamaño excedido');
    return datos.slice(1);
  }
  if (modo !== 1) throw new Error('Modo de compresión desconocido');

  const out = [];
  let i = 1;
  while (i < datos.length) {
    const flags = datos[i++];
    for (let bit = 0; bit < 8 && i < datos.length; bit++) {
      if ((flags & (1 << bit)) !== 0) {
        if (i + 1 >= datos.length) throw new Error('Flujo truncado');
        const lo = datos[i++];
        const hi = datos[i++];
        const dist = (lo | ((hi >> 4) << 8)) + 1;
        const len = (hi & 0x0F) + MIN_COINC;
        if (dist > out.length) throw new Error('Referencia fuera de rango');
        if (out.length + len > MAX_SALIDA) throw new Error('Tamaño descomprimido excedido');
        for (let k = 0; k < len; k++) out.push(out[out.length - dist]);
      } else {
        if (out.length + 1 > MAX_SALIDA) throw new Error('Tamaño descomprimido excedido');
        out.push(datos[i++]);
      }
    }
  }
  return new Uint8Array(out);
}

export function aBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function desdeBase64Url(texto) {
  if (typeof texto !== 'string' || !/^[A-Za-z0-9_-]+$/.test(texto)) {
    throw new Error('Base64URL no válido');
  }
  const pad = (4 - (texto.length % 4)) % 4;
  const b64 = texto.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(pad);
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

export function comprimirTexto(str) {
  return aBase64Url(comprimirBytes(encUtf8.encode(str)));
}

export function descomprimirTexto(cod) {
  return decUtf8.decode(descomprimirBytes(desdeBase64Url(cod)));
}
