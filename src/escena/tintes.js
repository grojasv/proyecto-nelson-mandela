// Color medio de cada material con textura. Los de los datos (roble, azulejo…) mandan; aquí van los que no salen del piso.
import { color } from './obra.js';

export const TINTES = { madera: '#c9ab85', lino: '#ffffff', punto: '#ffffff', lana: '#ffffff', cesped: '#76804f', senda: '#a8a298', hoja: '#5b7440', tronco: '#8b7a62' };
/** Retoque (lineal) sobre el color de los datos: el revelado aclara y enfría el suelo, y así se ve del pardo que tiene. */
const RETOQUE = { roble: [0.92, 0.85, 0.765] };
/** Color lineal medio de un material con textura, o null si no lleva. */
export const tinte = (mat, acabados) => (acabados[mat] ? color(acabados[mat].color).map((v, k) => v * (RETOQUE[mat]?.[k] ?? 1)) : TINTES[mat] ? color(TINTES[mat]) : null);
/** Planta guardada en planta.bin → { alto, tronco, hojas } en metros, z hacia arriba. */
export function leerPlanta(buffer) {
  const c = new Uint32Array(buffer, 0, 5), r = { alto: c[4] / 1000 }; let b = 20; const alinea = () => { b += -b & 3; };
  for (const [k, nv, ni] of [['tronco', c[0], c[1]], ['hojas', c[2], c[3]]]) {
    const pos = Float32Array.from(new Int16Array(buffer, b, nv * 3), (v) => v / 8192); b += nv * 6; alinea();
    const nor = Float32Array.from(new Int8Array(buffer, b, nv * 3), (v) => v / 127); b += nv * 3; alinea();
    const uv = Float32Array.from(new Uint16Array(buffer, b, nv * 2), (v) => v / 65535); b += nv * 4; alinea();
    const idx = new Uint16Array(buffer, b, ni); b += ni * 2; alinea();
    r[k] = { pos: Array.from(pos), nor: Array.from(nor), uv, idx };
  }
  return r;
}
/** Número que cambia si cambia la malla (redondeada a milímetros): avisa de que hay que volver a hornear. */
export function huella(piezas) {
  let h = 2166136261;
  for (const p of piezas) if (p.luz) for (let i = 0; i < p.pos.length; i += 3) h = Math.imul(h ^ (Math.round((p.pos[i] * 1.3 + p.pos[i + 1] * 1.7 + p.pos[i + 2] * 1.1) * 200) + 77777), 16777619);
  return (h >>> 0).toString(36);
}
