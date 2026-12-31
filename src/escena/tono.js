// Revelado: AgX (no quema ni vira los colores) con algo más de contraste y color, como una foto ya ajustada.
import * as THREE from 'three';

export function ponerRevelado(renderer) {
  const viejo = 'vec3 CustomToneMapping( vec3 color ) { return color; }', c = THREE.ShaderChunk.tonemapping_pars_fragment;
  if (c.includes(viejo)) THREE.ShaderChunk.tonemapping_pars_fragment = c.replace(viejo, '') + `
vec3 CustomToneMapping( vec3 color ) {
  vec3 c = AgXToneMapping(color); c = pow(max(c, vec3(0.0)), vec3(1.32)) * 1.16; float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return clamp(mix(vec3(y), c, 1.18), 0.0, 1.0);
}`;
  renderer.toneMapping = THREE.CustomToneMapping;
}
