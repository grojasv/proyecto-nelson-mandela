// Núcleo: geometría pura del piso. Sin Three.js ni DOM. Metros; ejes descritos en docs/CONTRATOS.md.
// Todo lo demás (3D, plano, superficies, exportaciones) sale de estas funciones.

export const areaPoligono = (p) => {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length];
    a += x0 * y1 - x1 * y0;
  }
  return Math.abs(a) / 2;
};
export const areaCaja = ([x0, y0, x1, y1]) => (x1 - x0) * (y1 - y0);
export const dentroCaja = ([x0, y0, x1, y1], x, y, m = 0) => x >= x0 - m && x <= x1 + m && y >= y0 - m && y <= y1 + m;
export const dentroPoligono = (p, x, y) => {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
};

// --- plantas giradas: la `caja` se escribe sin girar y `giro` (grados, de +x hacia +y) la gira alrededor de su centro
const marcoDe = (o) => {
  const c = o.caja ?? [Math.min(...o.poligono.map((p) => p[0])), Math.min(...o.poligono.map((p) => p[1])), Math.max(...o.poligono.map((p) => p[0])), Math.max(...o.poligono.map((p) => p[1]))];
  const g = ((o.giro ?? 0) * Math.PI) / 180;
  return { cx: (c[0] + c[2]) / 2, cy: (c[1] + c[3]) / 2, cs: Math.cos(g), sn: Math.sin(g) };
};
/** De los ejes sin girar de un objeto al plano, y al revés. */
export const aPlano = (o, [u, v]) => { if (!o.giro) return [u, v]; const { cx, cy, cs, sn } = marcoDe(o), a = u - cx, b = v - cy; return [cx + a * cs - b * sn, cy + a * sn + b * cs]; };
export const aLocal = (o, [x, y]) => { if (!o.giro) return [x, y]; const { cx, cy, cs, sn } = marcoDe(o), a = x - cx, b = y - cy; return [cx + a * cs + b * sn, cy - a * sn + b * cs]; };
/** Contorno real en planta de cualquier objeto con caja (girada o no) o con polígono. */
export const planta = (o) => o.poligono ?? [[o.caja[0], o.caja[1]], [o.caja[2], o.caja[1]], [o.caja[2], o.caja[3]], [o.caja[0], o.caja[3]]].map((p) => aPlano(o, p));
export const recto = (o) => !!o.caja && !o.giro;
export const dentroPlanta = (o, x, y, m = 0) => (o.poligono ? dentroPoligono(o.poligono, x, y) : dentroCaja(o.caja, ...aLocal(o, [x, y]), m));
/** Distancia de un punto al borde de un polígono y el punto más cercano. */
export function alBorde(pol, x, y) {
  let d = Infinity, q = null;
  for (let i = 0; i < pol.length; i++) {
    const [x0, y0] = pol[i], [x1, y1] = pol[(i + 1) % pol.length], a = x1 - x0, b = y1 - y0, l = a * a + b * b;
    const t = l ? Math.min(1, Math.max(0, ((x - x0) * a + (y - y0) * b) / l)) : 0, k = Math.hypot(x - x0 - a * t, y - y0 - b * t);
    if (k < d) { d = k; q = { p: [x0 + a * t, y0 + b * t], lado: i }; }
  }
  return { d, ...q };
}
/** Parte convexa de `pol` donde eje·p ≤ tope (signo 1) o ≥ tope (signo −1); k = 0 para x, 1 para y. */
function mitad(pol, k, tope, signo) {
  const r = [];
  pol.forEach((p, i) => {
    const q = pol[(i + 1) % pol.length], a = (p[k] - tope) * signo, b = (q[k] - tope) * signo;
    if (a <= 0) r.push(p);
    if ((a < 0 && b > 0) || (a > 0 && b < 0)) { const t = a / (a - b); r.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  });
  return r.length > 2 && areaPoligono(r) > 1e-6 ? r : null;
}
/** Como `recortar`, para muros girados o con extremos en ángulo: devuelve prismas convexos sin solape. */
function recortarGirado(muro, huecos) {
  let piezas = [{ poligono: planta(muro), z: [...muro.z] }];
  for (const h of huecos) {
    const [u0, v0, u1, v1] = h.caja, k = u1 - u0 >= v1 - v0 ? 0 : 1, L = [[u0, u1], [v0, v1]], sig = [];
    for (const p of piezas) {
      const c0 = Math.max(p.z[0], h.z[0]), c1 = Math.min(p.z[1], h.z[1]); let medio = p.poligono.map((q) => aLocal(h, q));
      const trozos = [];
      if (c1 - c0 > 1e-4) for (const [e, lado, signo] of [[k, 0, 1], [k, 1, -1], [1 - k, 0, 1], [1 - k, 1, -1]]) {
        if (!medio) break;
        // El redondeo del plano a milímetros puede dejar una lámina opaca
        // delante del vidrio. Si el corte llega al borde, usar el borde real.
        if (medio.every(q => (q[e] - L[e][lado]) * signo >= -0.001)) continue;
        const fuera = mitad(medio, e, L[e][lado], signo); if (fuera) trozos.push(fuera);
        medio = mitad(medio, e, L[e][lado], -signo);
      } else medio = null;
      if (!medio) { sig.push(p); continue; }
      const pon = (pol, z) => { if (z[1] - z[0] > 1e-4) sig.push({ poligono: pol.map((q) => aPlano(h, q)), z }); };
      for (const t of trozos) pon(t, p.z);
      pon(medio, [p.z[0], c0]); pon(medio, [c1, p.z[1]]);
    }
    piezas = sig;
  }
  return piezas;
}

/** Aplica una variante (reforma) a los datos: quita, cambia y pone. Sin variante devuelve los mismos datos. */
export function conVariante(datos, id, posicion) {
  const v = id && datos.variantes?.find((k) => k.id === id);
  if (!v) return datos;
  const quita = new Set(v.quita ?? []), lugar = v.posiciones?.find((p) => p.id === posicion) ?? v.posiciones?.[0], cajas = lugar?.cajas ?? {};
  // `reforma`: qué versión es y qué ha cambiado, para rotularla y dibujarla. `posicion` siempre es una que existe.
  const d = { ...datos, variante: v.id, reforma: { ...v, posicion: lugar, quitado: datos.huecos.filter((h) => quita.has(h.id)), nuevo: new Set(Object.values(v.pone ?? {}).flat().map((o) => o.id)) } };
  for (const k of ['espacios', 'muros', 'huecos', 'equipamiento', 'instalaciones', 'muebles', 'recorrido'])
    d[k] = [...datos[k].filter((o) => !quita.has(o.id)), ...(v.pone?.[k] ?? [])].map((o) => ({ ...o, ...v.cambia?.[o.id], ...(cajas[o.id] && { caja: cajas[o.id] }) }));
  return d;
}

/** Carpeta de la luz horneada de esta versión, bajo `luz/`. */
export const carpetaLuz = ({ proyecto, reforma: r }) => proyecto.id + (r ? `/${r.id}${r.posicion ? '-' + r.posicion.id : ''}` : '');

/** Resta huecos (cajas 3D) a un muro y devuelve cajas 3D sin solape. */
function recortar(muro, huecos) {
  let piezas = [{ caja: [...muro.caja], z: [...muro.z] }];
  for (const h of huecos) {
    const sig = [];
    for (const p of piezas) {
      const [x0, y0, x1, y1] = p.caja, [z0, z1] = p.z;
      const a = [Math.max(x0, h.caja[0]), Math.max(y0, h.caja[1]), Math.min(x1, h.caja[2]), Math.min(y1, h.caja[3])];
      const c0 = Math.max(z0, h.z[0]), c1 = Math.min(z1, h.z[1]);
      if (a[2] - a[0] < 1e-4 || a[3] - a[1] < 1e-4 || c1 - c0 < 1e-4) { sig.push(p); continue; }
      const pon = (caja, z) => { if (caja[2] - caja[0] > 1e-4 && caja[3] - caja[1] > 1e-4 && z[1] - z[0] > 1e-4) sig.push({ caja, z }); };
      if (x1 - x0 >= y1 - y0) { // muro a lo largo de x
        pon([x0, y0, a[0], y1], [z0, z1]); pon([a[2], y0, x1, y1], [z0, z1]);
        pon([a[0], y0, a[2], a[1]], [z0, z1]); pon([a[0], a[3], a[2], y1], [z0, z1]);
      } else {
        pon([x0, y0, x1, a[1]], [z0, z1]); pon([x0, a[3], x1, y1], [z0, z1]);
        pon([x0, a[1], a[0], a[3]], [z0, z1]); pon([a[2], a[1], x1, a[3]], [z0, z1]);
      }
      pon(a, [z0, c0]); pon(a, [c1, z1]);
    }
    piezas = sig;
  }
  return piezas;
}

export function crearPiso(datos) {
  if (datos.formato !== 'piso/1') throw new Error('Formato de piso desconocido: ' + datos.formato);
  const espacio = new Map(datos.espacios.map((e) => [e.id, e]));
  const muro = new Map(datos.muros.map((m) => [m.id, m]));
  const hueco = new Map(datos.huecos.map((h) => [h.id, h]));
  const H = datos.alturas.libre.valor;

  /** Muros con sus huecos ya restados: [{muro, tipo, poligono, giro, z, caja?}]. `caja` solo en los que están a escuadra. */
  const solidos = datos.muros.flatMap((m) => {
    const hs = datos.huecos.filter((h) => h.muro === m.id);
    return recto(m) ? recortar(m, hs).map((p) => ({ muro: m.id, tipo: m.tipo, giro: 0, poligono: planta(p), ...p })) : recortarGirado(m, hs).map((p) => ({ muro: m.id, tipo: m.tipo, giro: m.giro ?? 0, ...p }));
  });

  /** Falsos techos: volumen entre su cara inferior y el techo general: [{espacio, poligono, z:[z0,z1], fuente, margen}] */
  const falsosTechos = datos.espacios.flatMap((e) => {
    const r = [];
    if (e.techo.z !== null && e.techo.z < H - 1e-3) r.push({ espacio: e.id, poligono: e.poligono, z: [e.techo.z, H], fuente: e.techo.fuente, margen: e.techo.margen });
    for (const t of e.techosBajos ?? []) {
      r.push({ espacio: e.id, poligono: planta(t), z: [t.z, H], fuente: t.fuente, margen: t.margen });
    }
    return r;
  });

  const areaEspacio = (id) => areaPoligono(espacio.get(id).poligono);
  /** Superficie para rótulos y fichas: incluye lo que forma parte del espacio (p. ej. su armario empotrado). */
  const superficie = (id) => areaEspacio(id) + datos.espacios.filter((e) => e.parteDe === id).reduce((a, e) => a + areaEspacio(e.id), 0);

  /** Estancias que una reforma une al quitar un tabique: [{hueco, espacios:[a,b], nombre, m2}]. Su superficie suma el suelo que ganan. */
  const uniones = datos.reforma ? datos.huecos.filter((h) => h.tipo === 'paso' && datos.reforma.nuevo.has(h.id) && h.une[1]).map((hueco) => {
    const [a, b] = hueco.une.map((k) => espacio.get(k));
    return { hueco, espacios: hueco.une, nombre: `${a.nombre} y ${b.nombre.toLowerCase()}`, m2: superficie(a.id) + superficie(b.id) + areaCaja(hueco.caja) };
  }) : [];

  /** Tabla de comparación con el promotor. */
  const superficies = () => {
    const filas = datos.tabla.filas.map((f) => {
      const modelo = f.espacios.reduce((a, k) => a + areaEspacio(k), 0) + (f.huecos ?? []).reduce((a, k) => a + areaCaja(hueco.get(k).caja), 0);
      return { ...f, modelo, diferencia: modelo - f.m2 };
    });
    for (const u of uniones) {
      const modelo = areaCaja(u.hueco.caja);
      filas.push({ nombre: 'Suelo donde estaba el tabique', espacios: [], modelo, m2: 0, diferencia: modelo, nota: `${u.nombre}, unidos: ${num(u.m2)} m².` });
    }
    const dentro = filas.filter((f) => !f.espacios.some((k) => espacio.get(k).exterior));
    return { filas, totalInterior: dentro.reduce((a, f) => a + f.modelo, 0), totalTabla: datos.tabla.totalInterior };
  };

  const espacioEn = (x, y) => datos.espacios.find((e) => dentroPoligono(e.poligono, x, y))
    ?? espacio.get(datos.huecos.find((h) => dentroPlanta(h, x, y))?.une[0]) ?? null;

  /** Altura libre en un punto (null al aire libre o fuera). */
  const techoEn = (x, y) => {
    const h = datos.huecos.find((k) => dentroPlanta(k, x, y));
    if (h) return h.z[1];
    const e = espacioEn(x, y);
    if (!e) return null;
    return e.techosBajos?.find((t) => dentroPlanta(t, x, y))?.z ?? e.techo.z;
  };

  /**
   * Contornos que no se pueden atravesar andando: [{id, poligono, caja?}]. `caja` solo si está a escuadra.
   * `muebles`: incluye el mobiliario. Las puertas abiertas no estorban; las de apertura 0, sí.
   * `altura`: hasta dónde estorba lo que cuelga.
   */
  const obstaculos = ({ muebles = false, altura = 1.2 } = {}) => {
    const r = solidos.filter((s) => s.z[0] < altura && s.z[1] > 0.3).map((s) => ({ id: s.muro, poligono: s.poligono, caja: s.caja }));
    const pon = (id, o) => r.push({ id, poligono: planta(o), caja: recto(o) ? o.caja : undefined });
    const corre = (h) => h.hojas?.some((o) => o.tipo === 'corredera');
    for (const h of datos.huecos) if (h.z[0] < 0.3 && h.hojas && !corre(h) && !h.hojas.some((o) => o.apertura > 0)) pon(h.id, h);
    for (const h of datos.huecos) for (const o of h.hojas ?? []) if (o.tipo === 'fija' || o.tipo === 'corredera') { // el trozo de hueco que tapa la hoja, con el giro del hueco entero
      const [x0, y0, x1, y1] = h.caja, c = x1 - x0 >= y1 - y0 ? [o.de, y0, o.a, y1] : [x0, o.de, x1, o.a];
      const pol = planta({ caja: c }).map((p) => aPlano(h, p)); r.push({ id: h.id, poligono: pol, caja: h.giro ? undefined : c });
    }
    for (const q of datos.equipamiento) if (q.z[0] < altura && q.z[1] > 0.3) pon(q.id, q);
    if (muebles) for (const f of datos.muebles) if (f.z[1] > 0.1) pon(f.id, f);
    return r;
  };

  /** Empuja un círculo fuera de los obstáculos. Devuelve la posición corregida. */
  const mover = (desde, hasta, radio, obs) => {
    let [x, y] = desde;
    const dx = hasta[0] - x, dy = hasta[1] - y, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (radio * 0.4)));
    for (let i = 0; i < n; i++) {
      x += dx / n; y += dy / n;
      for (let v = 0; v < 3; v++) for (const { caja, poligono } of obs) {
        if (!caja) {
          const b = alBorde(poligono, x, y), dentro = dentroPoligono(poligono, x, y);
          if (!dentro && b.d >= radio) continue;
          if (b.d > 1e-6) { const k = ((dentro ? -1 : 1) * radio) / b.d; x = b.p[0] + (x - b.p[0]) * k; y = b.p[1] + (y - b.p[1]) * k; }
          continue;
        }
        const [x0, y0, x1, y1] = caja;
        const cx = Math.min(Math.max(x, x0), x1), cy = Math.min(Math.max(y, y0), y1);
        let ex = x - cx, ey = y - cy; const d = Math.hypot(ex, ey);
        if (d >= radio) continue;
        if (d > 1e-6) { x = cx + (ex / d) * radio; y = cy + (ey / d) * radio; }
        else { // centro dentro: sale por la cara más cercana
          const s = [[x - x0, -1, 0], [x1 - x, 1, 0], [y - y0, 0, -1], [y1 - y, 0, 1]].sort((a, b) => a[0] - b[0])[0];
          x += s[1] * (s[0] + radio); y += s[2] * (s[0] + radio);
        }
      }
    }
    return [x, y];
  };

  /** Puntos a los que se engancha la herramienta de medir: [{p:[x,y,z], id, fuente, margen}] */
  const margenDe = (o) => o.margen ?? datos.fuentes[o.fuente]?.margen ?? datos.fuentes.supuesto.margen;
  const puntosIman = [];
  for (const e of datos.espacios) for (const [x, y] of e.poligono) {
    puntosIman.push({ p: [x, y, 0], id: e.id, fuente: 'plano', margen: e.exterior ? e.techo.margen : datos.fuentes.plano.margen });
    const z = techoEn(x + (x < centro(e)[0] ? 1e-3 : -1e-3), y + (y < centro(e)[1] ? 1e-3 : -1e-3)) ?? e.techo.z;
    if (z) puntosIman.push({ p: [x, y, z], id: e.id, fuente: e.techo.fuente, margen: Math.max(e.techo.margen, datos.fuentes.plano.margen), margenZ: e.techo.margen });
  }
  /** Dos estancias unidas comparten techo a la vista: de cuál es una altura, si coincide con el de alguna. */
  const techoUnido = (u, z) => u.espacios.map((id) => espacio.get(id)).find((e) => e.techo.z && Math.abs(z - e.techo.z) < 0.03);
  for (const h of datos.huecos) for (const x of [h.caja[0], h.caja[2]]) for (const y of [h.caja[1], h.caja[3]]) for (const z of h.z) {
    // El borde de arriba de un paso abierto hasta el techo está a la altura de ese techo.
    const u = z && uniones.find((k) => k.hueco === h), techo = u && techoUnido(u, z)?.techo;
    puntosIman.push({ p: [...aPlano(h, [x, y]), z], id: h.id, fuente: h.fuente, margen: margenDe(h), ...(techo && { fuenteZ: techo.fuente, margenZ: techo.margen }) });
  }
  for (const q of datos.equipamiento) for (const x of [q.caja[0], q.caja[2]]) for (const y of [q.caja[1], q.caja[3]]) for (const z of q.z)
    puntosIman.push({ p: [...aPlano(q, [x, y]), z], id: q.id, fuente: q.fuente, margen: margenDe(q) });
  function centro(e) { const n = e.poligono.length; return e.poligono.reduce((a, [x, y]) => [a[0] + x / n, a[1] + y / n], [0, 0]); }

  const equipos = new Set(datos.equipamiento);
  /** De dónde sale la posición de un punto. Los puntos sueltos toman la fuente de la cara de muro más cercana. */
  const origenDePunto = ([x, y, z]) => {
    // Solo un punto enganchado es la esquina; a unos centímetros de una jamba ya se mide la pared.
    let mejor = null, dm = 0.002;
    for (const q of puntosIman) { const d = Math.hypot(q.p[0] - x, q.p[1] - y, q.p[2] - z); if (d < dm) { dm = d; mejor = q; } }
    if (mejor) return { id: mejor.id, fuente: mejor.fuente, margen: mejor.margen, margenZ: mejor.margenZ, ...(mejor.fuenteZ && { fuenteZ: mejor.fuenteZ }), iman: true };
    const abierto = uniones.find((u) => alBorde(planta(u.hueco), x, y).d < 0.03 || dentroPlanta(u.hueco, x, y)), arriba = abierto && techoUnido(abierto, z);
    if (arriba) return { id: arriba.id, fuente: arriba.techo.fuente, margen: arriba.techo.margen, iman: false };
    dm = 0.03;
    for (const o of [...datos.huecos, ...datos.equipamiento, ...datos.muros]) {
      // En el suelo o en el plano manda la cara que para: un mueble bajo no llega al suelo, pero estorba; una losa o un plato de ducha, no.
      const suelo = Math.abs(z) < 0.03, z0 = suelo && o.z[0] < 1.2 && equipos.has(o) ? 0 : o.z[0];
      if (z < z0 - 0.03 || z > o.z[1] + 0.03 || (suelo && o.z[1] < 0.05)) continue;
      const { d } = alBorde(planta(o), x, y);
      if (d < dm - 1e-6) { dm = d; mejor = o; } // a igual distancia, el hueco o el equipo antes que su muro
    }
    if (mejor) return { id: mejor.id, fuente: mejor.fuente, margen: margenDe(mejor), iman: false };
    const e = espacioEn(x, y);
    if (e?.techo.z && Math.abs(z - techoEn(x, y)) < 0.03) return { id: e.id, fuente: e.techo.fuente, margen: e.techo.margen, iman: false };
    // Una altura tomada a plomo junto al paso puede ser la del techo de la otra estancia.
    const otro = e && uniones.filter((u) => u.espacios.includes(e.id)).map((u) => techoUnido(u, z)).find(Boolean);
    if (otro) return { id: otro.id, fuente: otro.techo.fuente, margen: otro.techo.margen, iman: false };
    return { id: e?.id ?? null, fuente: Math.abs(z) < 0.03 ? 'plano' : 'supuesto', margen: Math.abs(z) < 0.03 ? datos.fuentes.plano.margen : datos.fuentes.supuesto.margen, iman: false };
  };

  /** Distancia con su origen: la fuente menos fiable de los dos extremos y el margen combinado. */
  const medir = (a, b) => {
    const oa = origenDePunto(a), ob = origenDePunto(b);
    const fiab = ['foto', 'tabla', 'plano', 'supuesto'], horizontal = Math.hypot(a[0] - b[0], a[1] - b[1]);
    // En una altura a plomo no cuenta el error en planta, y el suelo es el cero: queda solo el margen de lo que está arriba.
    const aPlomo = horizontal < 0.02 && [[a, oa], [b, ob]].filter(([p]) => Math.abs(p[2]) > 0.02).map(([, o]) => o);
    const cuentan = aPlomo?.length ? aPlomo : [oa, ob];
    return {
      metros: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), horizontal, vertical: Math.abs(a[2] - b[2]),
      fuente: cuentan.map((o) => (aPlomo && o.fuenteZ) || o.fuente).sort((p, q) => fiab.indexOf(q) - fiab.indexOf(p))[0], margen: Math.hypot(...cuentan.map((o) => (aPlomo ? o.margenZ ?? o.margen : o.margen))), extremos: [oa, ob],
    };
  };

  return { datos, espacio, muro, hueco, solidos, falsosTechos, areaEspacio, superficie, uniones, superficies, espacioEn, techoEn, obstaculos, mover, puntosIman, origenDePunto, medir };
}

/** Margen en centímetros enteros, siempre hacia arriba: 0.0424 → 5. Lo usan pantalla, plano, PDF y DXF. */
export const cmMargen = (m) => Math.ceil(m * 100 - 1e-6);

/** 12.3456 → "12,35" */
// El pellizco de 1e-9 redondea hacia arriba los medios que el coma flotante deja justo por debajo (10,835 → 10,84).
export const num = (v, d = 2) => (v + Math.sign(v) * 1e-9).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
