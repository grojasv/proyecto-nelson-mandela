// Un solo material base para casi todo: PBR de three.js con la luz horneada (mapa + luz por vértice),
// reflejos de la estancia corregidos por su caja y brillos apagados donde no llega luz.
import * as THREE from 'three';
import { tinte } from './tintes.js';
import { SOMBRA } from './obra.js';

/** Metros que cubre cada textura (ancho, alto) y si lleva relieve. */
const TEXTURAS = {
  roble: { m: (a) => [a.lama[0] * 16, a.lama[1] * 2], relieve: 0.6 },
  azulejo: { m: (a) => [a.pieza[0] * 2, a.pieza[1] * 4], relieve: 0.8 },
  gres: { m: (a) => [a.pieza[0] * 2, a.pieza[1] * 2], relieve: 0.6 },
  gresExterior: { m: (a) => [a.pieza[0] * 3, a.pieza[1] * 3], relieve: 0.8 },
  madera: { m: () => [1.83, 1.83] }, lino: { m: () => [0.135, 0.135], relieve: 0.9 }, punto: { m: () => [0.14, 0.14], relieve: 1.1 }, lana: { m: () => [0.157, 0.195], relieve: 1.6 },
  cesped: { m: () => [2.6, 2.6], ext: true }, senda: { m: () => [1.92, 1.92], ext: true }, hoja: { m: () => [1, 1] }, tronco: { m: () => [1, 1] },
};
/** A qué altura de la textura de roble empieza la primera tabla de cada una de sus 16 hileras (hay dos por hilera). */
const TESTAS = [0.472, 0.4025, 0.0063, 0.1399, 0.4775, 0.0666, 0.426, 0.1418, 0.4925, 0.1895, 0.417, 0.2443, 0.0218, 0.0557, 0.2981, 0.0161];
/** Textura de un material: la suya o la que diga `textura` en su acabado (varios suelos y azulejos salen así de las mismas descargas). */
export const texturaDe = (mat, acabados) => acabados[mat]?.textura ?? mat;
/** Metros (ancho, alto) que cubre la textura de un material. */
export const medidaTextura = (mat, acabados) => TEXTURAS[texturaDe(mat, acabados)]?.m(acabados[mat]);
export const ARCHIVOS = Object.entries(TEXTURAS).flatMap(([k, t]) => (t.relieve ? [k, k + '_n'] : [k]));

/** Rejilla de alambre y barrotes: dibujos de un píxel con mipmaps, para que de lejos se vean como un velo. */
function trama(ancho, alto, llena) {
  const d = new Uint8Array(ancho * alto * 4); for (let j = 0; j < alto; j++) for (let i = 0; i < ancho; i++) d.set([255, 255, 255, 255 * llena(i, j)], (j * ancho + i) * 4);
  const t = new THREE.DataTexture(d, ancho, alto); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export function crearMateriales({ datos, texturas, medias, luces, calidad }) {
  const comun = { bajoLuz: { value: luces?.bajo ?? -7 }, pasosLuz: { value: luces?.pasos ?? 9.5 }, brilloExterior: { value: 1 }, mezcla: { value: 1 } };
  const tramas = { malla: trama(32, 32, (i, j) => i < 3 || j < 3), barrotes: trama(32, 4, (i) => i < 6), junta: trama(32, 4, (i) => i > 13 && i < 18), lamas: trama(4, 32, (i, j) => (j < 9 ? 0.8 : 0.42 * Math.max(0, 1 - (j - 9) / 9))),
    sombra: trama(64, 64, (i, j) => { const d = Math.hypot(...[i, j].map((v) => Math.max(0, Math.abs(v - 31.5) / 32 - SOMBRA))) / (1 - SOMBRA); return 0.62 * Math.max(0, 1 - d) ** 1.6; }) }; tramas.malla.repeat.set(20, 20); tramas.barrotes.repeat.set(9, 1);
  const cache = new Map(), copias = new Map(), alta = calidad !== 'media';
  /** La textura a la medida de un acabado. Los que la comparten llevan una copia: misma imagen en la gráfica, distinta repetición. */
  const aMedida = (archivo, mat, w, h) => {
    let t = texturas[archivo]; if (!t) return null; const k = archivo + '|' + mat;
    if (datos.acabados[mat]?.textura) { if (!copias.has(k)) { const c = t.clone(); c.needsUpdate = true; copias.set(k, c); } t = copias.get(k); }
    t.repeat.set(1 / w, 1 / h); return t;
  };

  function material(mat, espacio, atlas, sala) {
    const clave = mat + '|' + espacio + '|' + atlas; if (cache.has(clave)) return cache.get(clave);
    const base = texturaDe(mat, datos.acabados), { rugosidad: fijo, variacion, contraste } = datos.acabados[mat] ?? {}, t = TEXTURAS[base], ext = atlas === 'ext', m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMap: sala.env, shadowSide: THREE.DoubleSide, name: mat });
    const u = { ...comun, mapaLuz: { value: sala.mapa(atlas) }, mapaAntes: { value: sala.mapa(atlas) }, salaMin: { value: sala.min }, salaMax: { value: sala.max }, salaCentro: { value: sala.centro }, salaFoco: { value: sala.foco }, salaLuz: sala.luz };
    if (t && !texturas[base]) m.color.setRGB(...tinte(mat, datos.acabados));
    else if (t) {
      const c = tinte(mat, datos.acabados), k = medias[base] ?? [1, 1, 1], [w, h] = t.m(datos.acabados[mat]);
      m.map = aMedida(base, mat, w, h); m.color.setRGB(c[0] / k[0], c[1] / k[1], c[2] / k[2]);
      if (contraste !== undefined) u.media = { value: new THREE.Vector3(...k) };
      if (t.relieve && alta && texturas[base + '_n']) { m.normalMap = aMedida(base + '_n', mat, w, h); m.normalScale.set(t.relieve, t.relieve); }
    }
    if (tramas[mat]) { m.map = tramas[mat]; m.transparent = true; m.side = THREE.DoubleSide; m.depthWrite = false; }
    if (mat === 'vidrio') { m.transparent = true; m.side = THREE.DoubleSide; m.depthWrite = false; }
    if (mat === 'hoja') m.side = THREE.DoubleSide;
    if (!ext && mat !== 'vidrio') m.dithering = true;
    m.userData.u = u; m.userData.atlas = atlas; m.userData.sala = sala;
    const def = { ...(ext ? { EXTERIOR: 1 } : {}), ...(mat === 'vidrio' ? { VIDRIO: 1 } : {}), ...(sala.caja ? { CAJA: 1 } : {}), ...(mat === 'cesped' && m.map ? { PRADO: 1 } : {}), ...(fijo ? { RUGOSIDAD: fijo.toFixed(3) } : {}),
      ...(variacion && base === 'roble' && m.map ? { TABLAS: variacion.toFixed(3) } : {}), ...(u.media ? { CONTRASTE: contraste.toFixed(3) } : {}) }; Object.assign(m.defines, def);
    m.customProgramCacheKey = () => Object.entries(def).join();
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      // centroid: con el suavizado de bordes, lo que se interpola no debe salirse del triángulo (daba luz negativa y puntos negros)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 brillo; attribute vec3 uvl; attribute vec3 luz; attribute vec3 luzAntes; centroid varying vec2 vBrillo; centroid varying vec3 vUvl; centroid varying vec3 vLuz; centroid varying vec3 vMundo;
uniform float bajoLuz; uniform float pasosLuz; uniform float mezcla;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vBrillo = brillo; vUvl = uvl; vLuz = exp2(luz * pasosLuz + bajoLuz); if (mezcla < 1.0) vLuz = mix(exp2(luzAntes * pasosLuz + bajoLuz), vLuz, mezcla); vMundo = (modelMatrix * vec4(position, 1.0)).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
centroid varying vec2 vBrillo; centroid varying vec3 vUvl; centroid varying vec3 vLuz; centroid varying vec3 vMundo;
uniform sampler2D mapaLuz; uniform sampler2D mapaAntes; uniform float mezcla; uniform float bajoLuz; uniform float pasosLuz; uniform float brilloExterior; uniform vec3 salaMin; uniform vec3 salaMax; uniform vec3 salaCentro; uniform vec4 salaFoco; uniform float salaLuz;
#ifdef CONTRASTE
uniform vec3 media;
#endif
// mapa de luz: r y g son el brillo en 16 bits (escala logarítmica); b, lo cálido o frío que es
vec3 leerLuz(vec3 t) { float y = exp2((t.r * 65280.0 + t.g * 255.0) / 65535.0 * pasosLuz + bajoLuz), k = t.b * 2.0 - 1.0; return y * vec3(exp2(k), 1.0, exp2(-k)); }
// mezcla: al mover lo suelto de una reforma, cuánto ha entrado ya la luz de su sitio nuevo
vec3 leerMapa(vec2 p) { vec3 l = leerLuz(texture2D(mapaLuz, p).rgb); return mezcla < 1.0 ? mix(leerLuz(texture2D(mapaAntes, p).rgb), l, mezcla) : l; }
// sin luz horneada: ambiente con volumen (rincones más oscuros y caída desde la ventana o la lámpara)
vec3 luzDeRepuesto(vec3 p, vec3 n) {
  float l = 0.8 + 0.2 * n.y;
#ifdef CAJA
  vec3 d = smoothstep(vec3(0.0), vec3(0.9), min(p - salaMin, salaMax - p)); d = mix(vec3(1.0), 0.6 + 0.4 * d, 1.0 - abs(n));
  vec3 v = salaFoco.xyz - p; float r = dot(v, v); l = 0.72 * d.x * d.y * d.z * (0.92 - 0.1 * n.y) + salaFoco.w * max(dot(n, v) / sqrt(r + 0.01), 0.0) / (r + 1.2);
#endif
  return vec3(0.985, 1.0, 1.02) * l * salaLuz;
}`)
        .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace('vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );', `
#ifdef CAJA
  vec3 aMax = (salaMax - vMundo) / reflectVec, aMin = (salaMin - vMundo) / reflectVec, aLejos = max(aMax, aMin);
  float aDist = min(min(aLejos.x, aLejos.y), aLejos.z);
  if (aDist > 0.0) reflectVec = normalize(mix(vMundo + reflectVec * aDist - salaCentro, reflectVec, pow2(roughness) * 0.5));
#endif
  vec4 envMapColor = textureLod(envMap, reflectVec, roughnessToMip(roughness));`))
        .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef CONTRASTE
  diffuseColor.rgb = diffuse * mix(media, texture2D(map, vMapUv).rgb, CONTRASTE);
#endif
#ifdef TABLAS
  { // cada tabla, un poco más clara o más oscura: así no se repite el dibujo y se distinguen como en un suelo de verdad
    const float testas[16] = float[16](${TESTAS.map((v) => v.toFixed(4)).join()});
    float h = floor(vMapUv.x * 16.0), t = floor((vMapUv.y - testas[int(mod(h, 16.0))]) * 2.0), a = fract(sin(dot(vec2(h, t), vec2(12.9898, 78.233))) * 43758.5453);
    diffuseColor.rgb *= 1.0 + TABLAS * (a * 2.0 - 1.0) * vec3(0.9, 1.0, 1.15);
  }
#endif`)
        .replace('#include <color_fragment>', `#include <color_fragment>
#ifdef PRADO
  { // manchas anchas: la misma hierba leída a dos escalas mucho mayores
    float a = texture2D(map, vMundo.zx * 0.0031 + 0.37).g, c = texture2D(map, vMundo.xz * vec2(0.017, 0.011)).g, m = (a * 0.6 + c * 0.4) * 3.9 - 1.0;
    diffuseColor.rgb *= clamp(1.0 + m * 0.75, 0.55, 1.5) * mix(vec3(1.0), vec3(1.12, 1.0, 0.86), clamp(0.5 + m * 1.6, 0.0, 1.0));
  }
#endif`)
        .replace('#include <roughnessmap_fragment>', `
#ifdef RUGOSIDAD
  float roughnessFactor = RUGOSIDAD;
#else
  float roughnessFactor = clamp(vBrillo.x, 0.02, 1.0);
#endif`)
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vBrillo.y;')
        .replace('#include <lights_fragment_maps>', `
#ifdef VIDRIO
  vec3 luzPi = vec3(salaLuz);
#else
  vec3 luzPi = vUvl.z < -0.5 ? luzDeRepuesto(vMundo, inverseTransformDirection(geometryNormal, viewMatrix)) : mix(max(vLuz, 0.0), leerMapa(vUvl.xy), step(0.5, vUvl.z));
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
  return { material, comun, todos: cache, destruir() { for (const m of cache.values()) m.dispose(); for (const t of [...Object.values(tramas), ...copias.values()]) t.dispose(); } };
}
