// Piso inventado con todos los objetos nuevos, para probarlos sin los datos de ninguna vivienda.
// Cuatro estancias en fila (cocina, baño, dormitorio, salón) y un balcón delante de la cocina y el baño.
import fs from 'node:fs';

const base = JSON.parse(fs.readFileSync(new URL('../../proyectos/nelson-mandela/piso.json', import.meta.url)));
const H = 2.5, M = 0.1, F = 3.4, ANCHOS = { cocina: 4.2, bano: 3.2, dormitorio: 4.4, salon: 5 };
export const acabados = {
  ...base.acabados,
  roble: { nombre: 'Lamas de roble tostado', color: '#96714a', lama: [0.14, 1.2], sentido: 'y', rugosidad: 0.36, variacion: 0.16 },
  gres: { nombre: 'Gres gris mate 60 × 60 cm', color: '#96938e', pieza: [0.6, 0.6], rugosidad: 0.55 },
  azulejo: { nombre: 'Azulejo gris claro satinado 60 × 30 cm', color: '#d0cecb', pieza: [0.6, 0.3], rugosidad: 0.2 },
  gresBano: { nombre: 'Gres beige grisáceo 60 × 60 cm', textura: 'gres', color: '#bbb1a5', pieza: [0.6, 0.6], rugosidad: 0.45 },
  azulejoBano: { nombre: 'Azulejo beige grisáceo 90 × 30 cm', textura: 'azulejo', color: '#bfb3a6', pieza: [0.9, 0.3], rugosidad: 0.34 },
  robleInterior: { nombre: 'Roble barnizado', textura: 'madera', color: '#a97c50' },
  cocinaBlanca: { nombre: 'Frente blanco satinado', color: '#eeeeec' }, encimeraGris: { nombre: 'Encimera gris', color: '#8f8d89' },
  antracitaExterior: { nombre: 'Aluminio antracita', color: '#30353a' },
};

const espacios = [], muros = [], huecos = [], en = {}; let x = 0;
for (const [id, w] of Object.entries(ANCHOS)) {
  en[id] = x; espacios.push({ id, nombre: id, numero: espacios.length + 1, poligono: [[x, 0], [x + w, 0], [x + w, F], [x, F]], techo: { z: H, fuente: 'foto', margen: 0.03 }, suelo: { cocina: 'gres', bano: 'gresBano' }[id] ?? 'roble', paredes: { cocina: 'azulejo', bano: 'azulejoBano' }[id] ?? 'blanco' });
  muros.push({ id: 'tabique-' + id, tipo: 'tabique', caja: [x - M, 0, x, F], z: [0, H], fuente: 'plano' }, { id: 'fachada-' + id, tipo: 'fachada', caja: [x - M, -0.25, x + w, 0], z: [0, H], fuente: 'plano' }, { id: 'fondo-' + id, tipo: 'fachada', caja: [x - M, F, x + w, F + 0.2], z: [0, H], fuente: 'plano' });
  huecos.push({ id: 'ventana-' + id, tipo: 'ventana', muro: 'fachada-' + id, caja: [x + w / 2 - 0.7, -0.25, x + w / 2 + 0.7, 0], z: [0.95, 2.3], une: [id, null], fuente: 'foto', margen: 0.03, cajon: 0.2, hojas: [{ tipo: 'fija', de: x + w / 2 - 0.7, a: x + w / 2 + 0.7 }], marco: 0.07 });
  x += w + M;
}
muros.push({ id: 'cierre', tipo: 'fachada', caja: [x - M, -0.25, x, F + 0.2], z: [0, H], fuente: 'plano' });
const fin = en.dormitorio - M; espacios.push({ id: 'balcon', nombre: 'balcón', numero: 9, exterior: true, poligono: [[0, -1.9], [fin, -1.9], [fin, -0.25], [0, -0.25]], techo: { z: H }, suelo: 'gres' });

const eq = (id, tipo, caja, z, mas = {}) => ({ id, tipo, caja, z, fuente: 'foto', margen: 0.03, ...mas }), c = en.cocina, b = en.bano, d = en.dormitorio, s = en.salon;
const cocina = { frente: 'norte', acabado: 'cocinaBlanca', tirador: 'barra' }, y0 = F - 0.6, E = [0.87, 0.9], A = [1.45, H - 0.02];
export const equipamiento = [
  eq('bajo-puerta', 'muebleBajo', [c + 3.6, y0, c + 4.2, F], [0.1, 0.87], { ...cocina, reparto: 'una puerta' }), eq('lavavajillas', 'lavavajillas', [c + 3, y0, c + 3.6, F], [0, 0.87], { frente: 'norte' }),
  eq('bajo-cajones', 'muebleBajo', [c + 2.4, y0, c + 3, F], [0.1, 0.87], { ...cocina, reparto: 'dos cajones' }), eq('bajo-mixto', 'muebleBajo', [c + 1.8, y0, c + 2.4, F], [0.1, 0.87], { ...cocina, reparto: 'cajón y puerta', mano: 'izquierda' }),
  eq('torre', 'torreHorno', [c + 1.2, y0, c + 1.8, F], [0, H - 0.02], { ...cocina }), eq('frigorifico', 'frigorifico', [c + 0.58, y0 - 0.04, c + 1.18, F], [0, 1.86], { frente: 'norte', acabado: 'inox' }), eq('sobre-frigorifico', 'muebleAlto', [c + 0.6, y0, c + 1.2, F], [1.9, H - 0.02], { ...cocina, mano: 'izquierda' }),
  eq('encimera', 'encimera', [c + 1.8, y0 - 0.02, c + 4.2, F], E, { acabado: 'encimeraGris' }), eq('copete', 'frente', [c + 1.8, F - 0.015, c + 4.2, F], [0.9, 0.95], { acabado: 'encimeraGris' }),
  eq('fregadero', 'fregadero', [c + 3.65, F - 0.52, c + 4.1, F - 0.12], [0.7, 0.9], { montaje: 'bajo', frente: 'norte' }), eq('grifo', 'grifo', [c + 3.85, F - 0.32, c + 3.91, F - 0.03], [0.9, 1.3], { modelo: 'alto', frente: 'norte' }), eq('placa', 'placa', [c + 2.3, F - 0.55, c + 3, F - 0.07], [0.9, 0.906], { frente: 'norte' }),
  eq('campana', 'campana', [c + 2.2, F - 0.5, c + 3.1, F], [1.6, H], { frente: 'norte' }), eq('alto-1', 'muebleAlto', [c + 3.1, F - 0.34, c + 4.2, F], A, { ...cocina, hojas: 2 }), eq('alto-2', 'muebleAlto', [c + 1.8, F - 0.34, c + 2.2, F], A, cocina),
  eq('ducha-plato', 'platoDucha', [b, 2.6, b + 1.7, F], [0, 0.04], { desague: [b + 1.3, 3] }), eq('ducha-grifo', 'columnaDucha', [b + 1.33, 2.86, b + 1.7, 3.14], [1.05, 2.2], { frente: 'oeste', rociador: true }), eq('murete-ducha', 'murete', [b + 1.7, 2.6, b + 1.8, F], [0, 2.1], { acabado: 'hormigon' }),
  eq('mampara', 'mampara', [b, 2.57, b + 1.7, 2.63], [0.04, 2.04], { frente: 'norte', tipoHoja: 'corredera', fija: 'izquierda', apertura: 0.35 }), eq('mampara-fija', 'mampara', [b + 2.3, 1.2, b + 3.2, 1.24], [0, 2], { frente: 'norte', tipoHoja: 'fija', tirante: 0.7 }),
  eq('lavabo', 'lavabo', [b + 2, F - 0.46, b + 2.8, F], [0.32, 0.88], { acabado: 'lacadoBlanco', frente: 'norte', cajones: 2, suspendido: true }), eq('espejo', 'espejo', [b + 2.05, F - 0.02, b + 2.75, F], [1.05, 2], { frente: 'norte', radio: 0 }),
  eq('inodoro', 'inodoro', [b + 2.54, 1.5, b + 3.2, 1.87], [0, 0.79], { frente: 'oeste', forma: 'redonda' }), eq('banera', 'banera', [b, 0.3, b + 0.7, 2], [0, 0.56], { frente: 'este', acabado: 'azulejoBano', griferia: 'izquierda' }), eq('mampara-banera', 'mampara', [b + 0.65, 1.2, b + 0.68, 2], [0.56, 1.96], { frente: 'este', tipoHoja: 'fija' }), eq('toallero', 'barra', [b + 3.13, 2, b + 3.2, 2.6], [1.3, 1.345], { frente: 'oeste' }),
  eq('armario', 'armarioEmpotrado', [d + 0.3, F - 0.6, d + 2.3, F], [0, H], { frente: 'norte', acabado: 'robleInterior', hojas: 2, apertura: 'corredera' }), eq('armario-batiente', 'armarioEmpotrado', [d + 4.05, 0.05, d + 4.4, 1.05], [0, 2.3], { frente: 'oeste', acabado: 'robleInterior', hojas: 2, cerco: 0.06 }),
  eq('celosia', 'celosiaLamas', [3.6, -1.9, 3.68, -0.9], [0, H], { frente: 'oeste', acabado: 'antracitaExterior' }), eq('toldo', 'toldo', [0.2, -2.05, 3.5, -1.8], [2.2, 2.44], { frente: 'norte' }), eq('barandilla', 'barandilla', [0, -1.9, 3.6, -1.84], [0, 1.08], { acabado: 'antracitaExterior', pano: 'vidrioEntero' }),
  eq('clima', 'climaExterior', [4.1, -0.75, 5.05, -0.4], [1.1, 2.35], { frente: 'norte', colgado: H }), eq('caldera', 'caldera', [5.5, -0.56, 5.92, -0.26], [1.35, 2.05], { frente: 'norte' }), eq('lavadora', 'lavadora', [5.3, -0.9, 5.9, -0.3], [0, 0.85], { frente: 'norte' }),
];
const pt = (id, tipo, px, py, z, mira, espacio, mas = {}) => ({ id, tipo, x: px, y: py, z, mira, espacio, fuente: 'foto', margen: 0.05, ...mas }), xd = d + 4.4;
export const instalaciones = [
  pt('cocina-tomas', 'enchufe', c, 1.6, 1.6, 'este', 'cocina', { modulos: ['enchufe', 'enchufe', 'usb', 'tv'] }), pt('cocina-luz', 'plafon', c + 2.4, 1.9, H, 'abajo', 'cocina', { ancho: 0.24 }), pt('detector', 'detector', c + 1.4, 1.4, H, 'abajo', 'cocina'), pt('boca', 'bocaExtraccion', c + 0.8, 2.2, H, 'abajo', 'cocina'), pt('bano-foco', 'foco', b + 2.4, 2.4, H, 'abajo', 'bano', { ancho: 0.09, acabado: 'acero' }), pt('balcon-luz', 'plafon', 2, -1, H, 'abajo', 'balcon', { ancho: 0.3, forma: 'cuadrada' }), pt('bloque', 'aplique', 1, -0.25, 1.9, 'norte', 'balcon', { forma: 'bloque', ancho: 0.11 }),
  pt('oval', 'aplique', xd, 2.9, 1.95, 'oeste', 'dormitorio', { modelo: 'ovalado', ancho: 0.22 }), pt('focos', 'aplique', xd, 2.45, 1.8, 'oeste', 'dormitorio', { modelo: 'focos' }), pt('bombilla', 'portalamparas', xd - 1.5, 2.45, 2.5, 'abajo', 'dormitorio'), pt('termostato', 'termostato', xd, 2.1, 1.5, 'oeste', 'dormitorio'), pt('telefonillo', 'telefonillo', xd, 1.7, 1.5, 'oeste', 'dormitorio'), pt('cuadro', 'cuadroElectrico', xd, 1.2, 1.5, 'oeste', 'dormitorio'), pt('teleco', 'cuadroElectrico', xd, 1.2, 0.6, 'oeste', 'dormitorio', { ancho: 0.4, alto: 0.5, rejillas: true }),
  pt('tomas', 'interruptor', xd, 2.1, 1.05, 'oeste', 'dormitorio', { modulos: ['interruptor', 'tv', 'enchufe'] }), pt('enchufe', 'enchufe', xd, 2.6, 0.35, 'oeste', 'dormitorio'), pt('rejilla', 'rejilla', xd, 2.1, 2.25, 'oeste', 'dormitorio', { ancho: 0.6, alto: 0.15, dibujo: 'cuadricula' }), pt('registro', 'registro', xd, 2.9, 0.9, 'oeste', 'dormitorio', { ancho: 0.3, alto: 0.3 }),
];
const mu = (id, tipo, caja, z, frente, espacio) => ({ id, tipo, caja, z: [0, z], frente, espacio, nombre: id });
export const muebles = [
  mu('mesa-alta', 'mesaAlta', [c + 0.9, 0.5, c + 2.9, 1.3], 0.9, 'sur', 'cocina'), ...[0, 1, 2].map((k) => mu('taburete-' + k, 'taburete', [c + 1.15 + k * 0.6, 1.1, c + 1.55 + k * 0.6, 1.5], 0.65, 'norte', 'cocina')), mu('taburete-suelto', 'taburete', [c + 3.3, 1.5, c + 3.7, 1.9], 0.65, 'norte', 'cocina'),
  mu('comoda', 'comoda', [d + 2.6, F - 0.46, d + 3.9, F - 0.01], 0.82, 'norte', 'dormitorio'), mu('cama', 'cama', [d + 0.02, 0.5, d + 2.02, 2.1], 0.95, 'este', 'dormitorio'), mu('escritorio', 'escritorio', [d + 2.6, 0.05, d + 4.2, 0.7], 0.74, 'sur', 'dormitorio'),
  mu('sofa', 'sofa', [s + 0.1, F - 0.95, s + 2.9, F - 0.02], 0.8, 'norte', 'salon'), mu('mesa-comedor', 'mesaComedor', [s + 2.9, 0.5, s + 4.7, 1.4], 0.75, 'sur', 'salon'), ...[0, 1].flatMap((k) => [mu('silla-n' + k, 'silla', [s + 3.2 + k * 0.7, 0.12, s + 3.65 + k * 0.7, 0.57], 0.82, 'sur', 'salon'), mu('silla-s' + k, 'silla', [s + 3.2 + k * 0.7, 1.33, s + 3.65 + k * 0.7, 1.78], 0.82, 'norte', 'salon')]),
];
export const muestrario = { ...base, proyecto: { ...base.proyecto, id: 'muestrario', nombre: 'Muestrario' }, alturas: { ...base.alturas, libre: { valor: H, fuente: 'foto', margen: 0.03 } }, espacios, muros, huecos, equipamiento, instalaciones, muebles, acabados, variantes: [] };
/** El mismo muestrario con cada objeto girado alrededor de su centro. */
export const girado = (g) => ({ ...muestrario, ...Object.fromEntries(['equipamiento', 'instalaciones', 'muebles'].map((k) => [k, muestrario[k].map((o) => ({ ...o, giro: g }))])) });
