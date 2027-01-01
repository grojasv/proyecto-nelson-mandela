// Cielo (fotografía CC0) y vegetación en láminas que giran hacia la cámara.
import * as THREE from 'three';
import { aLocal } from '../nucleo/piso.js';
import { vegetacion } from './partes/exterior.js';

export function crearCielo(textura, escala, sol, solEnFoto, comun) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
    uniforms: { foto: { value: textura }, escala: { value: escala }, giro: { value: solEnFoto - sol.azimutPlano / 360 }, brilloExterior: comun.brilloExterior },
    vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform sampler2D foto; uniform float escala; uniform float giro; uniform float brilloExterior;
      #include <common>
      #include <dithering_pars_fragment>
      void main() { vec3 v = normalize(d); float u = atan(v.x, -v.z) / PI2 + giro, w = (0.5 - asin(clamp(v.y, -0.035, 1.0)) / PI) / 0.52;
        vec2 dx = dFdx(vec2(w)), dy = dFdy(vec2(w)); vec3 c = textureGrad(foto, vec2(u, w), dx * 0.5, dy * 0.5).rgb * escala;
        gl_FragColor = vec4(c * brilloExterior, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <dithering_fragment>
      }`,
  });
  const o = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), m); o.frustumCulled = false; o.renderOrder = 5; o.name = 'cielo'; return o;
}

const FICHA = { arbol1: [0, 0, 1.06], arbol2: [0.5, 0, 1.45], mata1: [0, 0.5, 2.5], mata2: [0.5, 0.5, 2.5] };
export function crearVegetacion(piso, textura, comun, sol, calidad) {
  let l = vegetacion(piso); if (!l.length) return null; if (calidad === 'media') l = l.filter((p, i) => p.tipo[0] === 'a' || i % 2);
  const g = new THREE.InstancedBufferGeometry(), n = l.length, sitio = new Float32Array(n * 4), hoja = new Float32Array(n * 4);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
  const ext = piso.datos.exterior, edificios = ext.edificios ?? (ext.edificio ? [ext.edificio] : []), az = (sol.azimutPlano * Math.PI) / 180, k = Math.tan((sol.altura * Math.PI) / 180), dx = Math.sin(az), dy = -Math.cos(az);
  l.forEach((p, i) => {
    const [u, v, f] = FICHA[p.tipo], zc = p.z + p.alto * 0.7; // ¿le tapa el sol el edificio?
    const sombra = edificios.some(e => {
      const a = aLocal(e,[p.x,p.y]), b = aLocal(e,[p.x+dx,p.y+dy]);
      let t = 0, fin = Infinity;
      for (let j=0;j<2;j++) {
        const d = b[j]-a[j], l = e.caja[j]-a[j], h = e.caja[j+2]-a[j];
        if (Math.abs(d)<1e-9) { if (l>0 || h<0) return false; continue; }
        t=Math.max(t,Math.min(l/d,h/d)); fin=Math.min(fin,Math.max(l/d,h/d));
      }
      return t<fin && zc+k*t < (e.cubierta ?? (ext.suelo ?? -9)+(e.alto ?? e.altura ?? (e.plantas ?? 5)*3));
    });
    sitio.set([p.x, p.z - 0.03, p.y, p.alto * f], i * 4); hoja.set([u, v, p.giro ? -1 : 1, sombra ? 0.62 : 1.45], i * 4);
  });
  g.setAttribute('sitio', new THREE.InstancedBufferAttribute(sitio, 4)); g.setAttribute('hoja', new THREE.InstancedBufferAttribute(hoja, 4));
  const m = new THREE.ShaderMaterial({
    uniforms: { foto: { value: textura }, brilloExterior: comun.brilloExterior }, side: THREE.DoubleSide, alphaToCoverage: true,
    vertexShader: `attribute vec4 sitio; attribute vec4 hoja; varying vec2 v; varying vec2 celda; varying float l; varying float h; varying vec3 tono;
      void main() { celda = vec2(position.x + 0.5, position.y); tono = hoja.y > 0.25 ? vec3(0.95, 1.1, 0.72) : vec3(1.2, 1.1, 0.78); vec3 c = vec3(sitio.x, sitio.y, sitio.z), o = cameraPosition; vec2 q = normalize(o.xz - c.xz + vec2(1e-4, 0.0)); vec3 lado = vec3(q.y, 0.0, -q.x);
        v = hoja.xy + vec2((position.x * hoja.z + 0.5) * 0.5, (1.0 - position.y) * 0.5) * 0.996 + 0.001; l = hoja.w; h = position.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(c + lado * position.x * sitio.w + vec3(0.0, position.y * sitio.w, 0.0), 1.0); }`,
    fragmentShader: `uniform sampler2D foto; uniform float brilloExterior; varying vec2 v; varying vec2 celda; varying float l; varying float h; varying vec3 tono;
      void main() { // al reducirse, el borde de cada dibujo coge píxeles del vecino (salían rayitas en el aire): se recorta, menos por abajo
        vec2 w = 2.5 * fwidth(celda) + 0.004; if (celda.x < w.x || celda.x > 1.0 - w.x || celda.y > 1.0 - w.y) discard;
        vec4 t = texture2D(foto, v); float a = clamp((t.a - 0.32) / max(fwidth(t.a), 0.0001) + 0.5, 0.0, 1.0); if (a < 0.05) discard;
        gl_FragColor = vec4(t.rgb * tono * l * (0.65 + 0.45 * h) * brilloExterior, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.name = 'vegetacion'; return o;
}
