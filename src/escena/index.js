// Escena 3D del piso. Contrato en docs/CONTRATOS.md. La malla sale de los datos; la luz, del horno (herramientas/).
import * as THREE from 'three';
import { planta as contorno, aLocal, aPlano, dentroPlanta, dentroPoligono, carpetaLuz } from '../nucleo/piso.js';
import { direccion } from './obra.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { construir, repartir, uvCarta, fundir, ATLAS, DIBUJOS } from './malla.js';
import { crearDescarga } from './descarga.js';
import { crearMateriales, ARCHIVOS } from './materiales.js';
import { crearCielo, crearVegetacion } from './cielo.js';
import { leerPlanta, huella } from './tintes.js';
import { ponerRevelado } from './tono.js';
import { grupoParaExportar } from './exportable.js';

// Un paño exterior se retira cuando el ojo queda al otro lado de su cara.
// Los ejes del muro ya contemplan el giro y los testeros oblicuos.
function caraExterior(piso,id) {
  const muro = piso.muro.get(id), pol = contorno(muro).map(p=>aLocal(muro,p));
  const ejes = [0,1].map(k=>pol.map(p=>p[k])), largo = a=>Math.max(...a)-Math.min(...a);
  const k = largo(ejes[0])<largo(ejes[1]) ? 0 : 1, v = ejes[k];
  const centro = (Math.min(...v)+Math.max(...v))/2;
  const salas = piso.datos.espacios.filter(e=>!e.exterior);
  const origen = ejes.map(a=>(Math.min(...a)+Math.max(...a))/2);
  let signo = 0;
  for (const lado of [1,-1]) {
    const q = [...origen]; q[k]+=lado*(largo(v)/2+.05);
    const [x,y] = aPlano(muro,q);
    if (salas.some(e=>dentroPoligono(e.poligono,x,y))) { signo=-lado; break; }
  }
  if (!signo) signo = Math.sign(salas.flatMap(e=>e.poligono).reduce((a,p)=>a+centro-aLocal(muro,p)[k],0));
  return ojo => (aLocal(muro,[ojo.x,ojo.z])[k]-centro)*signo>largo(v)/2;
}

const RAIZ = `${import.meta.env?.BASE_URL ?? '/'}escena/`;
const SOL_EN_FOTO = 0.5947; // columna del sol en la foto del cielo

const traer = crearDescarga(RAIZ), json = (r) => r.json(), bytes = (T) => async (r) => new T(await r.arrayBuffer());

async function textura(ruta, { color = true, repetir = true, anisotropia = 1, mip = true } = {}) {
  const b = await traer(ruta, async (r) => createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })); if (!b) return null;
  const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = repetir ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.anisotropy = anisotropia; t.needsUpdate = true; t.name = ruta; return t;
}

/** Color lineal medio de una imagen, por si falta texturas.json. */
function mediaDe(imagen) {
  const c = new OffscreenCanvas(16, 16).getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(imagen, 0, 0, 16, 16); const d = c.getImageData(0, 0, 16, 16).data;
  return [0, 1, 2].map((k) => { let s = 0; for (let i = k; i < d.length; i += 4) s += (d[i] / 255) ** 2.2; return Math.max(0.01, s / 256); });
}

/** `comunes`: lo que dejó otra escena del mismo proyecto (texturas y cielo), para no volver a bajarlo. Lo suelta la última en irse (`destruir`). */
export async function crearEscena(piso, { renderer, calidad = 'alta', alProgresar = () => {}, comunes = null }) {
  const { datos } = piso, alta = calidad !== 'media', sol = datos.orientacion.sol;
  renderer.outputColorSpace = THREE.SRGBColorSpace; ponerRevelado(renderer); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;

  // --- descarga
  let hechas = 0, total = 0; const cuenta = (p) => { total++; return p.then((v) => { alProgresar(Math.min(0.8, (0.8 * ++hechas) / total)); return v; }); };
  const aniso = Math.min(alta ? 8 : 4, renderer.capabilities.getMaxAnisotropy());
  /** Luz horneada de una versión: los números de la mezcla, sus mapas, la luz por vértice y el sitio de cada carta. */
  const deCarpeta = (datos, cuenta = (p) => p) => {
    const L = `luz/${carpetaLuz(datos)}/`, mapa = (n) => cuenta(textura(L + n + '.webp', { color: false, repetir: false, mip: false }));
    return { mapa, numeros: () => cuenta(traer(L + 'luz.json', json)), bin: (n, T = Uint8Array) => cuenta(traer(L + n + '.bin', bytes(T))),
      delPiso: async (n) => (await mapa(n + (alta ? '' : '-media'))) ?? mapa(n + (alta ? '-media' : '')) }; // si no llega, la misma luz en la otra resolución
  };
  const bajarLuz = async (datos, cuenta) => {
    const { mapa, numeros, bin, delPiso } = deCarpeta(datos, cuenta), luces = await numeros();
    if (!luces) return { luces, mapas: {}, vert: {}, sitio: {}, delPiso };
    const [mapas, sueltos, sitios] = await Promise.all([
      Promise.all([delPiso('fijo-vacio'), mapa('mueble'), mapa('ext')]), Promise.all(['fijo-vacio', 'fijo-amueblado', 'mueble', 'ext'].map((k) => bin(k))), Promise.all(['fijo', 'mueble', 'ext'].map((k) => bin(k + '-sitio', Uint16Array))),
    ]);
    const vert = { 'fijo-vacio': sueltos[0], 'fijo-amueblado': sueltos[1], mueble: sueltos[2], ext: sueltos[3] };
    vert['fijo-vacio'] ??= vert['fijo-amueblado']; vert['fijo-amueblado'] ??= vert['fijo-vacio'];
    return { luces, mapas: { 'fijo-vacio': mapas[0], mueble: mapas[1], ext: mapas[2] }, vert, sitio: { fijo: sitios[0], mueble: sitios[1], ext: sitios[2] }, delPiso };
  };
  const nombres = ARCHIVOS.filter((n) => alta || !n.endsWith('_n'));
  const bajarComunes = () => Promise.all([
    cuenta(traer('texturas.json', json)), cuenta(traer('planta.bin', async (r) => leerPlanta(await r.arrayBuffer()))), cuenta(textura('laminas.webp', { repetir: false })), cuenta(textura('cielo.webp')),
    Promise.all(nombres.map((n) => cuenta(textura(n + '.webp', { color: !n.endsWith('_n'), anisotropia: aniso })))),
  ]);
  const [primera, bajado] = await Promise.all([bajarLuz(datos, cuenta), comunes ?? bajarComunes()]), [mediasJson, planta, laminas, foto, texs] = bajado;
  const { luces, vert, sitio, delPiso } = primera; let mapasLuz = primera.mapas, mapasAntes = mapasLuz;
  const liso = (...c) => { const t = new THREE.DataTexture(new Uint8Array([...c, 255]), 1, 1); t.needsUpdate = true; return t; }, blanco = liso(128, 128, 128);
  const cielo = foto ?? liso(118, 132, 146); cielo.colorSpace = THREE.SRGBColorSpace; cielo.wrapT = THREE.ClampToEdgeWrapping;
  const texturas = Object.fromEntries(nombres.map((n, i) => [n, texs[i]]).filter(([, t]) => t)); // lo que falte se pinta de su color liso
  const medias = mediasJson ?? Object.fromEntries(Object.entries(texturas).map(([n, t]) => [n, mediaDe(t.image)]));

  // --- malla
  const recursos = { planta }, piezas = construir(piso, { recursos }).filter((p) => p.capa !== 'horno'), partes = repartir(piezas);
  const casa = (k) => luces && luces.atlas[k].cartas === partes[k].cartas.length && (luces.atlas[k].sueltos === partes[k].n || (!planta && k === 'mueble')); // la planta va la última: sin ella, lo demás sigue en su sitio
  const conLuz = ['fijo', 'mueble', 'ext'].every(casa);
  if (!luces) console.warn('Sin luz horneada: se usa una luz de ambiente aproximada.');
  else if (!conLuz) console.warn('La luz horneada no corresponde a estos datos: se usa una luz de ambiente aproximada. Hay que volver a hornear (herramientas/).');
  else if (planta && luces.huella !== huella(piezas)) console.warn('La malla ha cambiado algo desde que se horneó la luz: puede haber sombras fuera de sitio. Conviene volver a hornear (herramientas/).');
  const conMapa = (k) => conLuz && sitio[k] && mapasLuz[k === 'fijo' ? 'fijo-vacio' : k], conVert = (k) => conLuz && vert[k === 'fijo' ? 'fijo-vacio' : k]; // lo que no llegó usa la luz de repuesto
  const lado = (k) => luces.atlas[k].lado, cod = (v) => Math.round(255 * Math.min(1, Math.max(0, (Math.log2(v) - (luces?.bajo ?? -7)) / (luces?.pasos ?? 9.5))));

  // --- estancias: caja para corregir reflejos, luz media y su entorno
  const salas = new Map();
  let conMuebles = false;
  const mapaDe = (atlas, mapas = mapasLuz) => (atlas !== 'fijo' ? mapas[atlas] : (conMuebles && mapas['fijo-amueblado']) || mapas['fijo-vacio']) ?? blanco;
  for (const e of [...datos.espacios, { id: 'exterior' }, { id: 'fuera' }]) {
    const q = e.poligono, dentro = q && !e.exterior, xs = q?.map((p) => p[0]) ?? [0, 0], ys = q?.map((p) => p[1]) ?? [0, 0], h = e.techo?.z ?? 2.6;
    const min = new THREE.Vector3(Math.min(...xs), 0, Math.min(...ys)), max = new THREE.Vector3(Math.max(...xs), h, Math.max(...ys)), centro = min.clone().add(max).multiplyScalar(0.5); centro.y = 1.25;
    if (q && !dentroPoligono(q,centro.x,centro.z)) {
      const parada = datos.recorrido?.find(p=>p.espacio===e.id);
      if (parada) centro.set(parada.en[0],1.25,parada.en[1]);
      else {
        for (const [x,y] of q) {
          const u = x*.95+centro.x*.05, v = y*.95+centro.z*.05;
          if (dentroPoligono(q,u,v)) { centro.set(u,1.25,v); break; }
        }
      }
    }
    // de dónde viene la luz si no hay mapa: la lámpara de las estancias interiores o la ventana
    const v = datos.huecos.find((h) => ['ventana','balconera'].includes(h.tipo) && h.une.includes(e.id)), f = datos.instalaciones.find((p) => p.espacio === e.id && ['foco', 'plafon'].includes(p.tipo)), foco = new THREE.Vector4();
    if (v) foco.set((v.caja[0] + v.caja[2]) / 2, (v.z[0] + v.z[1]) / 2, (v.caja[1] + v.caja[3]) / 2, 1.6); else if (f) foco.set(f.x, f.z - 0.25, f.y, 0.9);
    salas.set(e.id, { id: e.id, min, max, centro, foco, caja: dentro, artificial: dentro && !v, luz: { value: 1 }, env: null, mapa: mapaDe });
  }
  for (const s of salas.values()) s.luz.value = s.caja ? ((conLuz && luces.salas.vacio[s.id]) || 0.35) : 1;

  const mats = crearMateriales({ datos, texturas, medias, luces, calidad });
  const raiz = new THREE.Group(); raiz.name = 'piso';
  const capas = Object.fromEntries(['fijo', 'techo', 'corte', 'recorte', 'mueble', 'ext', 'propio'].map((k) => { const g = new THREE.Group(); g.name = k; raiz.add(g); return [k, g]; }));
  const luzSol = new THREE.DirectionalLight(new THREE.Color().setRGB(...(luces?.sol.color ?? [1, 0.9, 0.77])), luces?.sol.fuerza ?? 11);
  { // sol y su sombra, ajustada al piso y dibujada una sola vez por cambio
    const M = datos.muros.flatMap(contorno), lim = new THREE.Box3(new THREE.Vector3(Math.min(...M.map((c) => c[0])), -0.3, Math.min(...M.map((c) => c[1])) - 1.8), new THREE.Vector3(Math.max(...M.map((c) => c[0])), 2.95, Math.max(...M.map((c) => c[1]))));
    for (const e of datos.espacios) for (const [x,y] of e.poligono) lim.expandByPoint(new THREE.Vector3(x,e.techo.z ?? 0,y));
    const a = (sol.azimutPlano * Math.PI) / 180, b = (sol.altura * Math.PI) / 180, d = new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)), c = lim.getCenter(new THREE.Vector3());
    luzSol.position.copy(c).addScaledVector(d, 14); luzSol.target.position.copy(c); raiz.add(luzSol, luzSol.target);
    const cam = luzSol.shadow.camera; cam.position.copy(luzSol.position); cam.lookAt(c); cam.updateMatrixWorld(); const inv = cam.matrixWorldInverse.copy(cam.matrixWorld).invert(), v = new THREE.Vector3(), r = new THREE.Box3();
    for (let i = 0; i < 8; i++) r.expandByPoint(v.set(i & 1 ? lim.max.x : lim.min.x, i & 2 ? lim.max.y : lim.min.y, i & 4 ? lim.max.z : lim.min.z).applyMatrix4(inv));
    Object.assign(cam, { left: r.min.x - 0.1, right: r.max.x + 0.1, bottom: r.min.y - 0.1, top: r.max.y + 0.1, near: 0.5, far: 30 }); cam.updateProjectionMatrix();
    luzSol.castShadow = true; luzSol.shadow.mapSize.setScalar(alta ? 4096 : 2048); luzSol.shadow.bias = -0.0004; luzSol.shadow.normalBias = 0.012; luzSol.shadow.radius = 1.6; luzSol.shadow.autoUpdate = false;
  }

  const paños = new Map(), cortes = [];
  // las ventanas y los toldos se retiran con la fachada en la que están
  const toldos = datos.equipamiento.filter(q=>q.tipo==='toldo').map(q=>{
    const [x0,y0,x1,y1] = q.caja, [dx,dy] = direccion(q.frente), atras = .05; // un punto 5 cm detrás de su espalda
    const p = aPlano(q,[(x0+x1)/2-dx*((x1-x0)/2+atras),(y0+y1)/2-dy*((y1-y0)/2+atras)]);
    return { id:q.id, muro:datos.muros.find(m=>dentroPlanta(m,...p))?.id };
  });
  for (const p of piezas) if (p.retirar && !paños.has(p.retirar)) paños.set(p.retirar,caraExterior(piso,p.retirar));
  for (const p of piezas) {
    const q = piso.hueco.get(p.id) ?? toldos.find(q=>q.id===p.id);
    if (q && paños.has(q.muro)) p.retirar=q.muro;
  }
  const grupo = { ext: 'exterior', propio: 'exterior' };
  if (paños.size) grupo.corte = grupo.recorte = 'fuera'; // con fachadas que se retiran hay muchos trozos de corte, que brillan por sí mismos: no se separan por estancia
  let lugar = datos.reforma?.posicion?.id, lugarAntes = lugar; const sitios = datos.reforma?.posicion?.cajas ?? null; // lo que cambia de sitio sin rehacer la escena va en mallas aparte
  const fundidas = fundir(piezas, (p) => `${p.capa}|${grupo[p.capa] ?? p.espacio}|${p.mat}` + (p.retirar || p.mostrar || sitios?.[p.id] ? `|${p.retirar ?? ''}|${p.mostrar ?? ''}` : '') + (sitios?.[p.id] ? '|' + p.id : '')), cambian = [], medibles = [], mallas = [], moviles = [];
  for (const [clave, q] of fundidas) {
    const [capa, espacio, mat, retirar, mostrar, suelta] = clave.split('|'), atlas = ATLAS[capa] ?? 'fijo', g = new THREE.BufferGeometry(), uvl = new Float32Array(q.nv * 3);
    for (const p of q.piezas) { // de dónde saca la luz cada vértice: 1 de su mapa, 0 de él mismo, -1 de repuesto
      const n = p.pos.length / 3; if (p.emite) continue;
      for (let i = 0; i < n; i++) {
        const c = p.luz && conLuz ? p.luz.carta[i] : null, v = p.base + i;
        if (c === null || !(c >= 0 ? conMapa(atlas) : conVert(atlas))) uvl[v * 3 + 2] = -1;
        else if (c >= 0) { const [a, b] = uvCarta(sitio[atlas], c, p.luz.uv?.[i] ?? p.luz.esquina[i], lado(atlas)); uvl.set([a, b, 1], v * 3); }
      }
    }
    const pintada = (origen) => { // la luz de los vértices sueltos, de una pasada del horno
      const luz = new Uint8Array(q.nv * 3);
      for (const p of q.piezas) {
        const n = p.pos.length / 3; if (p.emite) { luz.fill(cod(p.emite), p.base * 3, (p.base + n) * 3); continue; }
        if (p.luz && conVert(atlas)) for (let i = 0; i < n; i++) if (!(p.luz.carta[i] >= 0)) { const s = p.luz.suelto[i] * 3; luz.set(origen.subarray(s, s + 3), (p.base + i) * 3); }
      }
      return new THREE.BufferAttribute(luz, 3, true);
    };
    const vacio = pintada(vert[atlas === 'fijo' ? 'fijo-vacio' : atlas]);
    for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['brillo', 2]]) g.setAttribute(k, new THREE.BufferAttribute(q[k], n));
    g.setAttribute('uvl', new THREE.BufferAttribute(uvl, 3)); g.setAttribute('luz', vacio); g.setIndex(new THREE.BufferAttribute(q.index, 1));
    if (atlas === 'fijo' || (sitios && atlas === 'mueble')) cambian.push({ g, atlas, pintada, vacio, amueblado: new Map([[lugar, atlas === 'fijo' ? pintada(vert['fijo-amueblado']) : vacio]]) });
    const m = new THREE.Mesh(g, mats.material(mat, espacio, atlas, salas.get(espacio) ?? salas.get('fuera'))); m.name = clave; m.matrixAutoUpdate = false;
    const ext = atlas === 'ext', clara = ['vidrio', 'acido', 'malla'].includes(mat) || DIBUJOS.has(mat); m.castShadow = !ext && !clara && capa !== 'corte' && capa !== 'recorte'; m.receiveShadow = !ext;
    if (suelta) moviles.push({ m, id: suelta });
    if (retirar || mostrar) cortes.push({m,retirar,mostrar});
    if (mat === 'acido') { m.material.transparent=true; m.material.opacity=.82; m.renderOrder=9; }
    if (mat === 'vidrio') m.renderOrder = 10; if (['malla', 'barrotes'].includes(mat) || DIBUJOS.has(mat)) m.renderOrder = 8;
    capas[capa].add(m); mallas.push(m); m.userData.medible = !ext && !clara;
  }
  alProgresar(0.88);

  const domo = crearCielo(cielo, medias.cielo ?? 4, sol, SOL_EN_FOTO, mats.comun), verde = laminas && crearVegetacion(piso, laminas, mats.comun, sol, calidad);
  capas.ext.add(domo); if (verde) capas.ext.add(verde);

  // --- espejos: reflejo de verdad solo cuando se está en su estancia
  const espejos = [];
  for (const m of mallas.filter((k) => k.name.endsWith('|espejo'))) {
    if (!alta) continue;
    const p = m.geometry.attributes.position, n = new THREE.Vector3().fromBufferAttribute(m.geometry.attributes.normal, 0), c = new THREE.Box3().setFromBufferAttribute(p), t = c.getSize(new THREE.Vector3()), w = Math.max(t.x, t.z);
    const r = new Reflector(new THREE.PlaneGeometry(w, t.y), { textureWidth: 768, textureHeight: Math.round((768 * t.y) / w), clipBias: 0.001, color: 0xf2f4f4, multisample: 4 });
    const suya = r.getReflectionCamera; r.getReflectionCamera = function (k) { const v = suya.call(this, k); v.matrixAutoUpdate = v.matrixWorldAutoUpdate = true; return v; }; // el visor lleva a mano la matriz de su cámara y la copia lo heredaba: reflejaba desde donde no era
    c.getCenter(r.position); r.position.addScaledVector(n, 0.0005); r.lookAt(r.position.clone().add(n)); r.updateMatrix(); { const g = m.geometry.clone().applyMatrix4(r.matrix.clone().invert()); r.geometry.dispose(); r.geometry = new THREE.BufferGeometry().setAttribute('position', g.attributes.position.clone()).setIndex(g.index); } /* la misma silueta que el espejo */ r.visible = false; r.name = 'reflejo'; m.parent.add(r); espejos.push({ r, m, p: r.position, n });
  }

  // --- dibujos auxiliares: sombra del sol y entorno de cada estancia
  let techos = true, modo = 'dentro', pmrem = null; const objetivos = [];
  const aparte = (fn) => { // dibuja la escena suelta, con techos y sin tocar lo que tenga puesto el visor
    const padre = raiz.parent, s = new THREE.Scene(), antes = { t: capas.techo.visible, c: capas.corte.visible, e: capas.ext.visible, p: capas.propio.visible, rt: renderer.getRenderTarget() };
    const ocultos = cortes.filter(({m})=>!m.visible);
    for (const {m} of ocultos) m.visible=true;
    capas.recorte.visible=false;
    const M = raiz.matrix.clone(); s.add(raiz); capas.techo.visible = capas.ext.visible = capas.propio.visible = true; capas.corte.visible = false; espejos.forEach((e) => { e.r.visible = false; e.m.visible = true; });
    try { fn(s); } finally { for (const {m} of ocultos) m.visible=false; capas.recorte.visible=antes.c; capas.techo.visible = antes.t; capas.corte.visible = antes.c; capas.ext.visible = antes.e; capas.propio.visible = antes.p; if (padre) padre.add(raiz); else s.remove(raiz); raiz.matrix.copy(M); renderer.setRenderTarget(antes.rt); }
  };
  const sombra = () => aparte((s) => { // un dibujo mínimo basta para rehacer el mapa de sombra
    luzSol.shadow.needsUpdate = true; const rt = new THREE.WebGLRenderTarget(1, 1), c = new THREE.PerspectiveCamera(1, 1, 0.1, 0.2); c.position.set(0, 500, 0); renderer.setRenderTarget(rt); renderer.render(s, c); rt.dispose();
  });
  const envDe = new Map();
  const entornos = (soloLos) => {
    pmrem ??= new THREE.PMREMGenerator(renderer);
    aparte((s) => {
      const saca = (sala, y) => { const c = sala.centro.clone(); if (y) c.y = y; mats.comun.brilloExterior.value = sala.caja ? 1.6 : 1; return pmrem.fromScene(s, 0, 0.05, 700, { size: 256, position: c }); };
      const poner = (sala, rt) => { envDe.get(sala.id)?.dispose(); envDe.set(sala.id, rt); };
      for (const k of soloLos) { const sala = salas.get(k); poner(sala, saca(sala, k === 'exterior' ? 9 : 0)); }
      for (const m of mats.todos.values()) { const a = m.userData.sala; m.envMap = (envDe.get(a.id) ?? envDe.get(a.caja ? 'estar' : 'exterior') ?? [...envDe.values()][0]).texture; }
    });
  };
  if (salas.has('exterior')) salas.get('exterior').centro.set(4, 9, -20);
  { // entorno provisional solo con el cielo, para que el primer dibujo ya use el programa definitivo
    pmrem = new THREE.PMREMGenerator(renderer); const s = new THREE.Scene(); capas.ext.remove(domo); s.add(domo); const rt = pmrem.fromScene(s, 0, 0.1, 10, { size: 256 }); capas.ext.add(domo); objetivos.push(rt); for (const m of mats.todos.values()) m.envMap = rt.texture;
  }
  const CON_ENTORNO = [...salas.values()].filter((s) => (s.caja && s.id !== 'armario') || s.id === 'exterior' || s.id === 'terraza').map((s) => s.id);

  // --- estado
  const refrescar = () => {
    capas.mueble.visible = conMuebles; capas.techo.visible = techos; capas.recorte.visible = capas.corte.visible = !techos; const fuera = modo !== 'maqueta'; capas.ext.visible = capas.propio.visible = fuera;
    medibles.length = 0; for (const m of mallas) if (m.userData.medible && m.parent.visible) medibles.push(m);
  };
  const ponerLuz = () => {
    for (const c of cambian) { const de = (k) => (conMuebles && c.amueblado.get(k)) || c.vacio; c.g.setAttribute('luz', de(lugar)); if (sitios) c.g.setAttribute('luzAntes', de(lugarAntes)); }
    for (const m of mats.todos.values()) { const u = m.userData.u, a = m.userData.atlas; u.mapaLuz.value = mapaDe(a); u.mapaAntes.value = mapaDe(a, mapasAntes); }
  };
  let pendiente = null;
  const ponerMuebles = (si) => {
    si = !!si; conMuebles = si; refrescar(); ponerLuz(); sombra();
    const suyos = mapasLuz;
    if (si && conLuz && !suyos['fijo-amueblado']) return (pendiente ??= delPiso('fijo-amueblado').then((t) => { pendiente = null; if (roto) return soltar([t]); suyos['fijo-amueblado'] = t; if (conMuebles) { ponerLuz(); entornos(CON_ENTORNO); } }));
    entornos(CON_ENTORNO); return Promise.resolve();
  };

  // --- posiciones de una reforma: lo suelto se desliza a su sitio mientras la luz de antes se funde con la de esa posición.
  // Entre posiciones solo cambia la luz con muebles: la del piso vacío, la de la calle y el reparto de los mapas son los mismos.
  const soltar = (ts) => { for (const t of ts) { t?.image?.close?.(); t?.dispose(); } };
  const lugares = new Map([[lugar, { mapas: mapasLuz }]]), cerca = CON_ENTORNO.filter((id) => piso.uniones.some((u) => u.espacios.includes(id)));
  const mapasTodos = () => new Set([...lugares.values()].flatMap((l) => Object.values(l.mapas ?? {})));
  const bajarLugar = async (posicion) => {
    const { mapa, delPiso, bin } = deCarpeta({ ...datos, reforma: { ...datos.reforma, posicion } });
    const [fijo, mueble, vFijo, vMueble] = await Promise.all([delPiso('fijo-amueblado'), mapa('mueble'), bin('fijo-amueblado'), bin('mueble')]);
    if (roto || !fijo || !mueble || vFijo?.length !== vert['fijo-amueblado']?.length || vMueble?.length !== vert.mueble?.length) { soltar([fijo, mueble]); return null; }
    for (const c of cambian) c.amueblado.set(posicion.id, c.pintada(c.atlas === 'fijo' ? vFijo : vMueble));
    for (const t of [fijo, mueble]) renderer.initTexture(t);
    return { ...primera.mapas, 'fijo-amueblado': fijo, mueble };
  };
  /** Los mapas de una posición, o null si no llegan: entonces se queda la luz que había, y otra vez se vuelve a intentar. */
  const mapasDe = (posicion) => {
    if (!conLuz) return null;
    let l = lugares.get(posicion.id); if (!l) { lugares.set(posicion.id, (l = {})); l.llegan = bajarLugar(posicion).then((m) => { if (m) l.mapas = m; else { lugares.delete(posicion.id); if (!roto) console.warn('No ha llegado la luz de esa posición: se queda la que había.'); } return m; }); }
    return l.mapas ?? l.llegan;
  };
  let pedido = 0, viaje = null, porMover = false, fundiendo = false, colocado = piso, roto = false; const TIEMPO = 0.55, mezcla = mats.comun.mezcla;
  const colocar = (k) => { for (const { m, de, a } of viaje.van) { m.position.set(de[0] + (a[0] - de[0]) * k, 0, de[1] + (a[1] - de[1]) * k); m.updateMatrix(); m.matrixWorldNeedsUpdate = true; } };
  const asentar = () => { sombra(); entornos(cerca); };
  const avanzar = (dt) => {
    if (!viaje && !fundiendo) return;
    if (viaje) { viaje.t = Math.min(1, viaje.t + dt / TIEMPO); colocar(1 - (1 - viaje.t) ** 3); if (viaje.t === 1) viaje = null; }
    if (fundiendo) { mezcla.value = Math.min(1, mezcla.value + dt / TIEMPO); fundiendo = mezcla.value < 1; }
    if (!viaje && !fundiendo) asentar();
  };
  const ponerPosicion = async (otro, { deGolpe = false } = {}) => {
    const mio = ++pedido, { id, cajas } = otro.datos.reforma.posicion, luz = mapasDe(otro.datos.reforma.posicion); colocado = otro; porMover = true;
    await (deGolpe ? luz : Promise.race([luz, new Promise((r) => setTimeout(r, 400))])); // un momento, para que mesa y sombra vayan a la vez
    if (mio !== pedido) return;
    porMover = false; viaje = { t: 0, van: moviles.map(({ m, id: k }) => ({ m, de: [m.position.x, m.position.z], a: [0, 1].map((i) => cajas[k][i] - sitios[k][i]) })) };
    const mapas = await luz; if (mio !== pedido) return;
    if (mapas && id !== lugar) { // a mitad de un fundido, volver es deshacerlo
      mezcla.value = fundiendo && id === lugarAntes ? 1 - mezcla.value : 0; fundiendo = true;
      mapasAntes = mapasLuz; mapasLuz = mapas; lugarAntes = lugar; lugar = id; ponerLuz();
    }
    if (deGolpe) avanzar(TIEMPO);
  };

  // exposición: se abre en las estancias oscuras y se cierra en la terraza. Depende solo del sitio (media de lo que hay alrededor sin
  // atravesar muros), no del tiempo: el visor deja de dibujar al pararse y una transición a medias se quedaría congelada.
  const metaDe = (x, y) => { const e = piso.espacioEn(x, y); if (!e || e.exterior) return [0.95, 1]; const s = salas.get(e.parteDe ?? e.id); return [(s.artificial ? 1.45 : 2.2) * (0.3 / s.luz.value) ** 0.7, 0.5]; }; // con lámpara, más cerrada: que se vea caer la luz del techo a los rincones
  const tapia = piso.solidos.filter((s) => s.z[0] < 1.5 && s.z[1] > 1.5).map((s) => s.poligono), macizo = (x, y) => tapia.some((p) => dentroPoligono(p, x, y));
  // la maqueta se ve de una vez, con una sola exposición: se abre si las estancias con ventana son oscuras (un piso con balcón techado), y la calle se cierra lo mismo
  const conVentana = [...salas.values()].filter((s) => s.caja && !s.artificial && s.luz.value > 1e-3), claridad = Math.exp(conVentana.reduce((t, s) => t + Math.log(s.luz.value), 0) / (conVentana.length || 1)), abrir = Math.max(1, 0.17 / claridad) ** 0.6;
  const exponer = (x, y) => {
    if (modo === 'maqueta') return [2.1 * abrir, 1 / abrir];
    let [a, b] = metaDe(x, y), n = 1; a = Math.log(a);
    for (let k = 0; k < 12; k++) for (let r = 0.12, c = Math.cos((k * Math.PI) / 6), s = Math.sin((k * Math.PI) / 6); r < 0.62; r += 0.12) { const u = x + c * r, v = y + s * r; if (macizo(u, v)) break; const [p, q] = metaDe(u, v), w = 1 - r; a += Math.log(p) * w; b += q * w; n += w; }
    return [Math.exp(a / n), b / n];
  };
  const ojo = new THREE.Vector3();
  const actualizar = (dt, camara) => {
    avanzar(dt);
    camara.getWorldPosition(ojo); const [e, b] = exponer(ojo.x, ojo.z);
    if (cortes.length) {
      const quitados = new Set();
      if (modo==='maqueta' && !techos) for (const [id,fuera] of paños) if (fuera(ojo)) quitados.add(id);
      for (const {m,retirar,mostrar} of cortes) m.visible=!quitados.has(retirar) && (!mostrar || quitados.has(mostrar));
    }
    renderer.toneMappingExposure = e; mats.comun.brilloExterior.value = b;
    for (const s of espejos) { const d = (ojo.x - s.p.x) * s.n.x + (ojo.z - s.p.z) * s.n.z, v = modo === 'dentro' && d > 0 && d < 3.2 && Math.hypot(ojo.x - s.p.x, ojo.z - s.p.z) < 3.5; s.r.visible = v; s.m.visible = !v; }
  };

  const alVolver = () => { sombra(); entornos(CON_ENTORNO); }; // el navegador puede soltar la GPU en segundo plano
  renderer.domElement.addEventListener('webglcontextrestored', alVolver);

  refrescar(); ponerLuz(); sombra(); entornos(CON_ENTORNO); alProgresar(1);

  return {
    raiz, medibles, actualizar, ponerMuebles, ponerPosicion, comunes: bajado,
    /** Qué versión se está dibujando y de qué posición es la luz puesta. */
    get version() { const { reforma: r } = colocado.datos; return r ? { variante: r.id, ...(r.posicion && { posicion: r.posicion.id, luz: lugar }) } : {}; },
    get moviendo() { return !!viaje || porMover || fundiendo; },
    /** Trae la luz de las demás posiciones, para que al pedirlas ya esté. */
    prevenir() { if (!roto) for (const p of datos.reforma?.posiciones ?? []) mapasDe(p); },
    verTechos(si) { techos = !!si; refrescar(); },
    modo(m) { modo = m; refrescar(); },
    paraExportar: ({ muebles = false } = {}) => grupoParaExportar(colocado, { muebles, recursos, texturas, medias }),
    /** Memoria gráfica en bytes, aproximada: `propia` de esta versión y `comun`, las texturas que comparten todas. */
    get peso() {
      const punto = (t, b) => (t?.image ? t.image.width * t.image.height * b : 0); let propia = luzSol.shadow.map ? luzSol.shadow.mapSize.x * luzSol.shadow.mapSize.y * 8 : 0, comun = 0; // la sombra guarda color y fondo
      const datosDe = new Set(cambian.flatMap((c) => [c.vacio, ...c.amueblado.values()])); raiz.traverse((o) => { const g = o.geometry; if (g) for (const a of [...Object.values(g.attributes), g.index]) if (a) datosDe.add(a); });
      for (const a of datosDe) propia += a.array.byteLength; for (const t of mapasTodos()) propia += punto(t, 4); for (const r of [...objetivos, ...envDe.values()]) propia += r.width * r.height * 8; // entornos: media precisión, cuatro canales
      for (const e of espejos) { const r = e.r.getRenderTarget(); propia += r.width * r.height * 56; }
      for (const t of [...Object.values(texturas), laminas, cielo]) comun += punto(t, 16 / 3); // con sus reducciones
      return { propia, comun };
    },
    /** Mientras no se ve, suelta la sombra del sol, que es lo que más ocupa; se rehace sola al volver a pintarse. */
    guardar() { luzSol.shadow.map?.dispose(); luzSol.shadow.map = null; luzSol.shadow.needsUpdate = true; },
    /** `conservar`: no soltar las texturas comunes, que otra escena sigue usando. */
    destruir({ conservar = !!comunes } = {}) {
      renderer.domElement.removeEventListener('webglcontextrestored', alVolver); raiz.removeFromParent();
      roto = true; for (const c of cambian) [c.vacio, ...c.amueblado.values()].forEach((a, i) => c.g.setAttribute('suelta' + i, a)); // three solo suelta lo que lleva puesto la malla
      raiz.traverse((o) => { o.geometry?.dispose(); }); espejos.forEach((e) => e.r.dispose()); domo.material.dispose(); verde?.material.dispose(); mats.destruir(); luzSol.dispose(); pmrem?.dispose();
      pedido = -1; soltar([...mapasTodos(), blanco, ...(conservar ? [] : [...Object.values(texturas), laminas, cielo])]); for (const r of [...objetivos, ...envDe.values()]) r.dispose();
    },
  };
}
