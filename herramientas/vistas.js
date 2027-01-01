// Vistas fijas de prueba de cada proyecto, en ejes de los datos: p = ojo, m = punto al que mira, f = campo vertical.
const O = 1.55;
const NELSON = {
  salon: { p: [2.45, 5.6, O], m: [1.15, 0, 1.15], f: 62 }, salonBalcon: { p: [1.9, 3.35, O], m: [1.6, -1, 1.35], f: 62 }, salonFondo: { p: [2.5, 0.35, O], m: [0.9, 6, 1.15], f: 62 },
  cocina: { p: [1.55, 4.9, O], m: [1.7, 8, 1.15], f: 62 }, cocinaDentro: { p: [3.7, 6.5, O], m: [0.6, 7.9, 1.0], f: 62 }, cocinaHorno: { p: [2.3, 6.45, O], m: [0.8, 8, 0.8], f: 62 }, celosia: { p: [2.5, 5.65, O], m: [0, 5.65, 1.25], f: 55 },
  distribuidor: { p: [7.3, 5.75, O], m: [2, 5.6, 1.2], f: 60 }, vestibulo: { p: [5.2, 5.6, O], m: [7.9, 6.05, 1.15], f: 62 }, entrada: { p: [7.2, 5.4, O], m: [6.7, 6.8, 1.15], f: 66 },
  dormitorio3: { p: [5.0, 4.75, O], m: [3.9, 0, 1.0], f: 62 }, dormitorio2: { p: [5.85, 4.8, O], m: [6.95, 0, 1.0], f: 62 }, principal: { p: [8.25, 3.1, O], m: [9.6, 0, 1.0], f: 64 }, principalArmario: { p: [8.25, 0.4, O], m: [9.6, 4, 1.05], f: 64 }, principalPaso: { p: [8.4, 5.6, O], m: [8.7, 0, 1.15], f: 60 },
  bano1Puerta: { p: [8.6, 4.4, O], m: [10.4, 4.5, 1.35], f: 62 }, bano1: { p: [9.25, 4.1, O], m: [10.1, 6.3, 0.95], f: 68 }, bano1Lavabo: { p: [9.1, 5.4, O], m: [10.4, 4.3, 1.1], f: 64 }, bano2: { p: [5.95, 6.35, O], m: [4.9, 7.9, 0.95], f: 68 }, bano2Lavabo: { p: [4.75, 6.4, O], m: [5.9, 7.8, 0.85], f: 64 },
  terraza: { p: [2.3, -0.5, O], m: [5, -14, 0.6], f: 60 }, terrazaDentro: { p: [2.7, -1.55, O], m: [0.9, 1.2, 1.0], f: 64 }, vistaVentana: { p: [4.7, 1.2, O], m: [5.6, -8, 1.0], f: 55 },
  maqueta: { maqueta: true, p: [10.5, 13.5, 11.5], m: [5.2, 3.6, 0.4], f: 40 }, maquetaCenital: { maqueta: true, p: [5.2, 4.2, 15.5], m: [5.2, 3.4, 0], f: 42 },
};
const FEMU = {
  pasoSalon: { p: [0.9, -1.6, O], m: [3.6, 0.3, 1.5], f: 62 }, pasoSalonTecho: { p: [1.6, -0.75, O], m: [3.4, -0.5, 2.25], f: 70 }, pasoSalonVuelta: { p: [4.1, 0.6, O], m: [1.2, -1.1, 1.5], f: 62 }, pasoSalonSuelo: { p: [3.2, -0.3, O], m: [2.35, -0.65, 0], f: 62 },
  pasoPrincipal: { p: [-0.2, -4.5, O], m: [5, -4.6, 1.4], f: 62 }, pasoPrincipalTecho: { p: [2.2, -4.5, O], m: [5, -4.9, 2.2], f: 66 }, pasoPrincipalVuelta: { p: [6.3, -4.9, O], m: [2.5, -4.6, 1.9], f: 62 }, principal: { p: [4.4, -4.4, O], m: [7.2, -6.2, 1.1], f: 64 },
  pasoDormitorio2: { p: [1.2, -1.65, O], m: [5, -2.0, 1.4], f: 62 }, pasoDormitorio2Techo: { p: [2.7, -1.65, O], m: [4.5, -2.4, 2.3], f: 66 }, pasoDormitorio2Vuelta: { p: [5.6, -1.6, O], m: [2.6, -1.9, 1.9], f: 62 },
  pasoDormitorio1: { p: [0.5, -4.5, O], m: [-4, -4.8, 1.4], f: 62 }, pasoDormitorio1Vuelta: { p: [-4.2, -4.9, O], m: [-1.3, -4.8, 1.9], f: 62 }, dormitorio1: { p: [-2.2, -4.5, O], m: [-5.4, -6.7, 1.3], f: 64 }, vistaDormitorio1: { p: [-5.0, -5.5, O], m: [-5.1, -8, 1.5], f: 62 },
  salon: { p: [2.85, -0.75, O], m: [6.6, 2.6, 1.15], f: 62 }, esquina: { p: [5.2, 1.3, O], m: [7, 3.2, 1.2], f: 62 }, cocina: { p: [1.25, 0.45, O], m: [1.3, 4.2, 1.15], f: 66 }, cocinaPuerta: { p: [1.9, 3.8, O], m: [0.9, 0, 1.2], f: 66 },
  // con ?variante=cocina-abierta&posicion=isla|peninsula
  abiertaCocina: { p: [1.2, 1.2, O], m: [5.2, 3.2, 1.15], f: 66 }, abiertaFondo: { p: [1.45, 3.7, O], m: [1.6, 0.2, 1.2], f: 66 }, abiertaSalon: { p: [6.5, 0.4, O], m: [2.0, 2.9, 1.0], f: 62 }, abiertaSofa: { p: [5.3, 3.3, O], m: [1.2, 1.6, 1.0], f: 66 }, abiertaTele: { p: [3.45, 0.2, O], m: [5.2, 4.2, 0.7], f: 66 },
  abiertaJunta: { p: [2.05, 1.35, O], m: [2.55, 0.85, 0], f: 50 }, abiertaCanto: { p: [3.9, 1.1, 1.3], m: [2.3, 2.6, 2.45], f: 62 }, abiertaLed: { p: [1.5, 1.35, 1.35], m: [1.5, 0.1, 1.25], f: 66 }, abiertaPuntaTabique: { p: [3.4, 1.5, O], m: [2.4, 0.5, 1.3], f: 62 },
  bano1: { p: [-0.6, -5.4, O], m: [-0.7, -7.3, 1], f: 68 }, bano2: { p: [3.0, -5.35, O], m: [1.6, -7, 1], f: 68 },
  galeriaPuerta: { p: [1.5, 4.9, O], m: [3.6, 6, 1.1], f: 70 }, galeriaOeste: { p: [0.45, 5.6, O], m: [4.6, 5.3, 1.1], f: 66 }, galeriaEste: { p: [3.75, 5.2, O], m: [0.2, 5.5, 1.1], f: 66 }, galeriaLadoLavadora: { p: [2.9, 5.0, O], m: [4.6, 5.6, 1], f: 70 },
  correderaSalon: { p: [5.6, 0.2, O], m: [7.6, 0.9, 1.1], f: 62 }, correderaSalonFuera: { p: [8.5, 1.55, O], m: [7.2, 0.5, 1.1], f: 70 }, correderaPrincipal: { p: [6.1, -4.5, O], m: [7.8, -5, 1.1], f: 64 }, correderaDormitorio2: { p: [6, -2.3, O], m: [7.6, -2.2, 1.1], f: 64 }, puertaGaleria: { p: [1.25, 2.9, O], m: [1.6, 5, 1.1], f: 66 }, puertaGaleriaFuera: { p: [1.1, 5.7, O], m: [1.6, 3.5, 1.1], f: 66 },
  balconSur: { p: [7.95, 1.6, O], m: [8.35, -5, 1.5], f: 66 }, balconNorte: { p: [8.5, -6.4, O], m: [8.05, 2, 1.5], f: 66 }, balconTechoSur: { p: [8.0, 1.7, O], m: [8.5, -3, 2.9], f: 74 }, balconTechoNorte: { p: [8.5, -6.5, O], m: [8.1, -2, 2.9], f: 74 }, balconCalle: { p: [8.4, -1.5, O], m: [20, 2, -4], f: 60 },
  maqueta: { maqueta: true, p: [10, 12, 15], m: [1.4, -1.2, 0.2], f: 40 }, maquetaCenital: { maqueta: true, p: [1.4, -0.9, 23], m: [1.4, -1, 0], f: 40 }, maquetaBalcon: { maqueta: true, p: [17, -5, 9], m: [4.5, -2, 0.5], f: 40 }, maquetaArmarios: { maqueta: true, p: [7, 0.5, 8], m: [2, -4.5, 1.5], f: 30 },
};
export const VISTAS = { 'nelson-mandela': NELSON, 'la-femu': FEMU };
