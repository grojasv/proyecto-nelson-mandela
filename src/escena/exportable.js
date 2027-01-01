// Malla ligera para exportar: una parte por objeto de los datos, con su id por nombre, en metros y sin mapas de luz.
import * as THREE from 'three';
import { Obra } from './obra.js';
import { fundir, DIBUJOS } from './malla.js';
import { oblicuo, ponerPrismas, rectangulos, carasVistas, clasePared, pintarCara } from './partes/muros.js';
import { ponerHuecos } from './partes/huecos.js';
import { ponerEquipamiento, ponerInstalaciones } from './partes/equipo.js';
import { ponerMuebles } from './partes/muebles.js';
import { tinte } from './tintes.js';
import { medidaTextura } from './materiales.js';

const CON_TEXTURA = new Set(['roble', 'gres', 'gresExterior', 'azulejo', 'madera']);

/** Piezas ligeras con id de los datos. Sin Three.js, para poder comprobarlas en los tests. */
export function piezasParaExportar(piso, { muebles = false, recursos = {} } = {}) {
  const { datos } = piso, o = new Obra({ detalle: 0, recursos }), ac = datos.acabados;
  if (oblicuo(piso)) ponerPrismas(o, piso, true);
  else obraRecta(o, piso, datos, ac);
  ponerHuecos(o, piso); ponerEquipamiento(o, piso); ponerInstalaciones(o, piso); if (muebles) ponerMuebles(o, piso);
  return o.piezas.filter((p) => p.idx.length && p.mat !== 'malla' && !DIBUJOS.has(p.mat));
}

export function grupoParaExportar(piso, { texturas = {}, medias = {}, ...opciones } = {}) {
  const raiz = new THREE.Group(), ac = piso.datos.acabados, mats = new Map(), grupos = new Map(); raiz.name = piso.datos.proyecto.id;
  const fotos = new Map(), foto = (k) => { // copia con su tamaño en metros ya metido en las uv: así la entiende cualquier programa
    const base = ac[k]?.textura ?? k;
    if (!CON_TEXTURA.has(base) || !texturas[base]) return null;
    if (!fotos.has(k)) { const t = new THREE.Texture(texturas[base].image); Object.assign(t, { name: k, flipY: false, colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); t.userData.mimeType = 'image/jpeg'; fotos.set(k, t); }
    return fotos.get(k);
  };
  const mat = (p) => {
    const t = tinte(p.mat, ac) ?? [1, 1, 1], c = p.col.map((v, i) => v * t[i]), k = [p.mat, ...c.map((v) => v.toFixed(3)), p.r, p.m].join();
    if (!mats.has(k)) { const m = new THREE.MeshStandardMaterial({ roughness: p.mat === 'espejo' ? 0.05 : p.r, metalness: p.m }); m.color.setRGB(...c); m.name = p.mat === 'vidrio' ? 'vidrio' : `${p.mat}-${m.color.getHexString()}`; if (foto(p.mat)) { const k = medias[ac[p.mat]?.textura ?? p.mat]; m.map = foto(p.mat); m.color.setRGB(...c.map((v, i) => Math.min(1, v / k[i]))); } if (p.mat === 'acido') { m.transparent = true; m.opacity = .8; } if (p.mat === 'vidrio') { m.transparent = true; m.opacity = 0.18; m.roughness = 0.05; m.side = THREE.DoubleSide; } mats.set(k, m); }
    return [k, mats.get(k)];
  };
  const usado = new Map(), f = fundir(piezasParaExportar(piso, opciones), (p) => { const [k, m] = mat(p), c = p.id + '\n' + k; usado.set(c, [p.id, m]); return c; });
  for (const [c, q] of f) {
    const [id, m] = usado.get(c); if (!grupos.has(id)) { const g = new THREE.Group(); g.name = id; grupos.set(id, g); raiz.add(g); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(q.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q.normal, 3)); g.setIndex(new THREE.BufferAttribute(q.index, 1)); g.normalizeNormals();
    if (m.map) { const [w, h] = medidaTextura(m.map.name, ac); g.setAttribute('uv', new THREE.BufferAttribute(q.uv.map((v, i) => v / (i % 2 ? h : w)), 2)); }
    const x = new THREE.Mesh(g, m); x.name = `${id}__${m.name}`; grupos.get(id).add(x);
  }
  for (const [id, g] of grupos) if (g.children.length === 1) { const m = g.children[0]; raiz.remove(g); g.remove(m); m.name = id; raiz.add(m); }
  return raiz;
}

function obraRecta(o, piso, datos, ac) {
  const cortes = [0, 1, 2].map((k) => datos.espacios.filter((e) => e.paredes === 'azulejo').flatMap((e) => (k < 2 ? e.poligono.map((p) => p[k]) : [e.techo.z])));
  for (const s of piso.solidos) { // cada muro, una caja cerrada; lo que da a un baño lleva su azulejo
    o.en({ id: s.muro, capa: 'fijo' }); const [x0, y0, x1, y1] = s.caja;
    for (const c of carasVistas([[[x0, y0, s.z[0]], [x1, y1, s.z[1]]]], [], (p, n) => (n[2] ? 'blanco' : clasePared(piso, p)), cortes)) pintarCara(o, c, c.clase, ac);
  }
  for (const e of datos.espacios) { // suelo de cada espacio, como losa fina bajo la cota 0
    o.en({ id: e.id, capa: 'fijo' }).con(e.suelo, '#ffffff', 0.5);
    for (const [x0, y0, x1, y1] of rectangulos(e.poligono)) o.caja([x0, y0, -0.02], [x1, y1, 0]);
  }
  piso.falsosTechos.forEach((f, i) => { o.en({ id: `techo-${f.espacio}-${i}`, capa: 'techo' }).con('liso', ac.blanco.color, 0.9); for (const [x0, y0, x1, y1] of rectangulos(f.poligono)) o.caja([x0, y0, f.z[0]], [x1, y1, f.z[1]]); });
}
