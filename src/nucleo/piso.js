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

  /** Muros con sus huecos ya restados: [{muro, tipo, caja, z}] */
  const solidos = datos.muros.flatMap((m) =>
    recortar(m, datos.huecos.filter((h) => h.muro === m.id)).map((p) => ({ muro: m.id, tipo: m.tipo, ...p })));

  /** Falsos techos: volumen entre su cara inferior y el techo general: [{espacio, poligono, z:[z0,z1], fuente, margen}] */
  const falsosTechos = datos.espacios.flatMap((e) => {
    const r = [];
    if (e.techo.z !== null && e.techo.z < H - 1e-3) r.push({ espacio: e.id, poligono: e.poligono, z: [e.techo.z, H], fuente: e.techo.fuente, margen: e.techo.margen });
    for (const t of e.techosBajos ?? []) {
      const [x0, y0, x1, y1] = t.caja;
      r.push({ espacio: e.id, poligono: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z: [t.z, H], fuente: t.fuente, margen: t.margen });
    }
    return r;
  });

  const areaEspacio = (id) => areaPoligono(espacio.get(id).poligono);
  /** Superficie para rótulos y fichas: incluye lo que forma parte del espacio (p. ej. su armario empotrado). */
  const superficie = (id) => areaEspacio(id) + datos.espacios.filter((e) => e.parteDe === id).reduce((a, e) => a + areaEspacio(e.id), 0);

  /** Tabla de comparación con el promotor. */
  const superficies = () => {
    const filas = datos.tabla.filas.map((f) => {
      const modelo = f.espacios.reduce((a, k) => a + areaEspacio(k), 0) + (f.huecos ?? []).reduce((a, k) => a + areaCaja(hueco.get(k).caja), 0);
      return { ...f, modelo, diferencia: modelo - f.m2 };
    });
    const dentro = filas.filter((f) => !f.espacios.some((k) => espacio.get(k).exterior));
    return { filas, totalInterior: dentro.reduce((a, f) => a + f.modelo, 0), totalTabla: datos.tabla.totalInterior };
  };

  const espacioEn = (x, y) => datos.espacios.find((e) => dentroPoligono(e.poligono, x, y))
    ?? espacio.get(datos.huecos.find((h) => dentroCaja(h.caja, x, y))?.une[0]) ?? null;

  /** Altura libre en un punto (null al aire libre o fuera). */
  const techoEn = (x, y) => {
    const h = datos.huecos.find((k) => dentroCaja(k.caja, x, y));
    if (h) return h.z[1];
    const e = espacioEn(x, y);
    if (!e) return null;
    return e.techosBajos?.find((t) => dentroCaja(t.caja, x, y))?.z ?? e.techo.z;
  };

  /**
   * Rectángulos que no se pueden atravesar andando: [{id, caja}].
   * `muebles`: incluye el mobiliario. Las puertas abiertas no estorban; las de apertura 0, sí.
   */
  const obstaculos = ({ muebles = false } = {}) => {
    const r = solidos.filter((s) => s.z[0] < 1.2 && s.z[1] > 0.3).map((s) => ({ id: s.muro, caja: s.caja }));
    for (const h of datos.huecos) if (h.z[0] < 0.3 && h.hojas && !h.hojas.some((o) => o.apertura > 0)) r.push({ id: h.id, caja: h.caja });
    for (const h of datos.huecos) for (const o of h.hojas ?? []) if (o.tipo === 'fija') r.push({ id: h.id, caja: [o.de, h.caja[1], o.a, h.caja[3]] });
    for (const q of datos.equipamiento) if (q.z[0] < 1.2 && q.z[1] > 0.3) r.push({ id: q.id, caja: q.caja });
    if (muebles) for (const f of datos.muebles) if (f.z[1] > 0.1) r.push({ id: f.id, caja: f.caja });
    return r;
  };

  /** Empuja un círculo fuera de los obstáculos. Devuelve la posición corregida. */
  const mover = (desde, hasta, radio, obs) => {
    let [x, y] = desde;
    const dx = hasta[0] - x, dy = hasta[1] - y, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (radio * 0.4)));
    for (let i = 0; i < n; i++) {
      x += dx / n; y += dy / n;
      for (let v = 0; v < 3; v++) for (const { caja: [x0, y0, x1, y1] } of obs) {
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
  for (const h of datos.huecos) for (const x of [h.caja[0], h.caja[2]]) for (const y of [h.caja[1], h.caja[3]]) for (const z of h.z)
    puntosIman.push({ p: [x, y, z], id: h.id, fuente: h.fuente, margen: margenDe(h) });
  for (const q of datos.equipamiento) for (const x of [q.caja[0], q.caja[2]]) for (const y of [q.caja[1], q.caja[3]]) for (const z of q.z)
    puntosIman.push({ p: [x, y, z], id: q.id, fuente: q.fuente, margen: margenDe(q) });
  function centro(e) { const n = e.poligono.length; return e.poligono.reduce((a, [x, y]) => [a[0] + x / n, a[1] + y / n], [0, 0]); }

  /** De dónde sale la posición de un punto. Los puntos sueltos toman la fuente de la cara de muro más cercana. */
  const origenDePunto = ([x, y, z]) => {
    let mejor = null, dm = 0.03;
    for (const q of puntosIman) { const d = Math.hypot(q.p[0] - x, q.p[1] - y, q.p[2] - z); if (d < dm) { dm = d; mejor = q; } }
    if (mejor) return { id: mejor.id, fuente: mejor.fuente, margen: mejor.margen, margenZ: mejor.margenZ, iman: true };
    dm = 0.03;
    for (const o of [...datos.huecos, ...datos.equipamiento, ...datos.muros]) {
      const [x0, y0, x1, y1] = o.caja;
      if (z < o.z[0] - 0.03 || z > o.z[1] + 0.03) continue;
      const fuera = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
      const d = fuera > 0 ? fuera : Math.min(x - x0, x1 - x, y - y0, y1 - y);
      if (d < dm) { dm = d; mejor = o; }
    }
    if (mejor) return { id: mejor.id, fuente: mejor.fuente, margen: margenDe(mejor), iman: false };
    const e = espacioEn(x, y);
    if (e?.techo.z && Math.abs(z - techoEn(x, y)) < 0.03) return { id: e.id, fuente: e.techo.fuente, margen: e.techo.margen, iman: false };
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
      fuente: cuentan.map((o) => o.fuente).sort((p, q) => fiab.indexOf(q) - fiab.indexOf(p))[0], margen: Math.hypot(...cuentan.map((o) => (aPlomo ? o.margenZ ?? o.margen : o.margen))), extremos: [oa, ob],
    };
  };

  return { datos, espacio, muro, hueco, solidos, falsosTechos, areaEspacio, superficie, superficies, espacioEn, techoEn, obstaculos, mover, puntosIman, origenDePunto, medir };
}

/** Margen en centímetros enteros, siempre hacia arriba: 0.0424 → 5. Lo usan pantalla, plano, PDF y DXF. */
export const cmMargen = (m) => Math.ceil(m * 100 - 1e-6);

/** 12.3456 → "12,35" */
// El pellizco de 1e-9 redondea hacia arriba los medios que el coma flotante deja justo por debajo (10,835 → 10,84).
export const num = (v, d = 2) => (v + Math.sign(v) * 1e-9).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
