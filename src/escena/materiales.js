// Un solo material base para casi todo: PBR de three.js con la luz horneada (mapa + luz por vértice),
// reflejos de la estancia corregidos por su caja y brillos apagados donde no llega luz.
import * as THREE from 'three';
import { tinte } from './tintes.js';

/** Metros que cubre cada textura (ancho, alto) y si lleva relieve. */
const TEXTURAS = {
  roble: { m: (a) => [a.lama[0] * 16, a.lama[1] * 2], relieve: 0.6 },
  azulejo: { m: (a) => [a.pieza[0] * 2, a.pieza[1] * 4], relieve: 0.8 },
  gres: { m: (a) => [a.pieza[0] * 2, a.pieza[1] * 2], relieve: 0.6 },
  gresExterior: { m: (a) => [a.pieza[0] * 3, a.pieza[1] * 3], relieve: 0.8 },
  madera: { m: () => [1.83, 1.83] }, lino: { m: () => [0.135, 0.135], relieve: 0.9 }, punto: { m: () => [0.14, 0.14], relieve: 1.1 }, lana: { m: () => [0.157, 0.195], relieve: 1.6 },
  cesped: { m: () => [2.6, 2.6], ext: true }, senda: { m: () => [1.92, 1.92], ext: true }, hoja: { m: () => [1, 1] }, tronco: { m: () => [1, 1] },
};
export const ARCHIVOS = Object.entries(TEXTURAS).flatMap(([k, t]) => (t.relieve ? [k, k + '_n'] : [k]));

/** Rejilla de alambre y barrotes: dibujos de un píxel con mipmaps, para que de lejos se vean como un velo. */
function trama(ancho, alto, llena) {
  const d = new Uint8Array(ancho * alto * 4); for (let j = 0; j < alto; j++) for (let i = 0; i < ancho; i++) d.set([255, 255, 255, llena(i, j) ? 255 : 0], (j * ancho + i) * 4);
  const t = new THREE.DataTexture(d, ancho, alto); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export function crearMateriales({ datos, texturas, medias, luces, calidad }) {
  const comun = { bajoLuz: { value: luces?.bajo ?? -7 }, pasosLuz: { value: luces?.pasos ?? 9.5 }, brilloExterior: { value: 1 } };
  const tramas = { malla: trama(32, 32, (i, j) => i < 3 || j < 3), barrotes: trama(32, 4, (i) => i < 6) }; tramas.malla.repeat.set(20, 20); tramas.barrotes.repeat.set(9, 1);
  const cache = new Map(), alta = calidad !== 'media';

  function material(mat, espacio, atlas, sala) {
    const clave = mat + '|' + espacio + '|' + atlas; if (cache.has(clave)) return cache.get(clave);
    const t = TEXTURAS[mat], ext = atlas === 'ext', m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMap: sala.env, shadowSide: THREE.DoubleSide, name: mat });
    if (t && texturas[mat]) {
      const c = tinte(mat, datos.acabados), k = medias[mat] ?? [1, 1, 1], [w, h] = t.m(datos.acabados[mat]);
      m.map = texturas[mat]; m.color.setRGB(c[0] / k[0], c[1] / k[1], c[2] / k[2]); m.map.repeat.set(1 / w, 1 / h);
      if (t.relieve && alta) { m.normalMap = texturas[mat + '_n']; m.normalMap.repeat.set(1 / w, 1 / h); m.normalScale.set(t.relieve, t.relieve); }
    }
    if (mat === 'malla' || mat === 'barrotes') { m.map = tramas[mat]; m.transparent = true; m.side = THREE.DoubleSide; m.depthWrite = false; }
    if (mat === 'vidrio') { m.transparent = true; m.side = THREE.DoubleSide; m.depthWrite = false; }
    if (mat === 'hoja') m.side = THREE.DoubleSide;
    if (!ext && mat !== 'vidrio') m.dithering = true;
    const u = { ...comun, mapaLuz: { value: sala.mapa(atlas) }, salaMin: { value: sala.min }, salaMax: { value: sala.max }, salaCentro: { value: sala.centro }, salaLuz: sala.luz };
    m.userData.u = u; m.userData.atlas = atlas; m.userData.sala = sala;
    const def = { ...(ext ? { EXTERIOR: 1 } : {}), ...(mat === 'vidrio' ? { VIDRIO: 1 } : {}), ...(sala.caja ? { CAJA: 1 } : {}) }; Object.assign(m.defines, def);
    m.customProgramCacheKey = () => Object.keys(def).join();
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 brillo; attribute vec3 uvl; attribute vec3 luz; varying vec2 vBrillo; varying vec3 vUvl; varying vec3 vLuz; varying vec3 vMundo;
uniform float bajoLuz; uniform float pasosLuz;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vBrillo = brillo; vUvl = uvl; vLuz = exp2(luz * pasosLuz + bajoLuz); vMundo = (modelMatrix * vec4(position, 1.0)).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vBrillo; varying vec3 vUvl; varying vec3 vLuz; varying vec3 vMundo;
uniform sampler2D mapaLuz; uniform float bajoLuz; uniform float pasosLuz; uniform float brilloExterior; uniform vec3 salaMin; uniform vec3 salaMax; uniform vec3 salaCentro; uniform float salaLuz;`)
        .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace('vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );', `
#ifdef CAJA
  vec3 aMax = (salaMax - vMundo) / reflectVec, aMin = (salaMin - vMundo) / reflectVec, aLejos = max(aMax, aMin);
  float aDist = min(min(aLejos.x, aLejos.y), aLejos.z);
  if (aDist > 0.0) reflectVec = normalize(mix(vMundo + reflectVec * aDist - salaCentro, reflectVec, pow2(roughness) * 0.5));
#endif
  vec4 envMapColor = textureLod(envMap, reflectVec, roughnessToMip(roughness));`))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vBrillo.x, 0.02, 1.0);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vBrillo.y;')
        .replace('#include <lights_fragment_maps>', `
#ifdef VIDRIO
  vec3 luzPi = vec3(salaLuz);
#else
  vec3 luzPi = mix(vLuz, exp2(texture2D(mapaLuz, vUvl.xy).rgb * pasosLuz + bajoLuz), step(0.5, vUvl.z));
#endif
  luzPi += salaLuz * 0.05; // las rendijas nunca quedan negras del todo
  irradiance = luzPi * PI;
  float ocluye = clamp(dot(luzPi, vec3(0.3, 0.6, 0.1)) / salaLuz, 0.0, 1.0);
#ifdef USE_ENVMAP
  radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * mix(0.12, 1.0, ocluye);
#endif`)
        .replace('#include <lights_fragment_end>', `
#ifdef EXTERIOR
  reflectedLight.directDiffuse = vec3(0.0); reflectedLight.directSpecular = vec3(0.0);
#endif
  RE_IndirectDiffuse(irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  RE_IndirectSpecular(radiance, irradiance, vec3(0.0), geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);`)
        .replace('#include <opaque_fragment>', `
#ifdef VIDRIO
  { float f = 1.0 - abs(dot(geometryNormal, geometryViewDir)); f = 0.045 + 0.9 * pow(f, 5.0); outgoingLight = radiance * diffuseColor.rgb; diffuseColor.a = f; }
#endif
#ifdef EXTERIOR
  outgoingLight *= brilloExterior;
#endif
#include <opaque_fragment>`);
    };
    cache.set(clave, m); return m;
  }
  return { material, comun, todos: cache, destruir() { for (const m of cache.values()) m.dispose(); for (const t of Object.values(tramas)) t.dispose(); } };
}
