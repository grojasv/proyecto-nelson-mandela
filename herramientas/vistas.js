// Vistas fijas de prueba, en ejes de los datos: p = ojo, m = punto al que mira, f = campo vertical.
const O = 1.55;
export const VISTAS = {
  salon: { p: [2.45, 5.6, O], m: [1.15, 0, 1.15], f: 62 }, salonBalcon: { p: [1.9, 3.35, O], m: [1.6, -1, 1.35], f: 62 }, salonFondo: { p: [2.5, 0.35, O], m: [0.9, 6, 1.15], f: 62 },
  cocina: { p: [1.55, 4.9, O], m: [1.7, 8, 1.15], f: 62 }, cocinaDentro: { p: [3.7, 6.5, O], m: [0.6, 7.9, 1.0], f: 62 }, cocinaHorno: { p: [2.3, 6.45, O], m: [0.8, 8, 0.8], f: 62 }, celosia: { p: [2.5, 5.65, O], m: [0, 5.65, 1.25], f: 55 },
  distribuidor: { p: [7.3, 5.75, O], m: [2, 5.6, 1.2], f: 60 }, vestibulo: { p: [5.2, 5.6, O], m: [7.9, 6.05, 1.15], f: 62 }, entrada: { p: [7.2, 5.4, O], m: [6.7, 6.8, 1.15], f: 66 },
  dormitorio3: { p: [5.0, 4.75, O], m: [3.9, 0, 1.0], f: 62 }, dormitorio2: { p: [5.85, 4.8, O], m: [6.95, 0, 1.0], f: 62 }, principal: { p: [8.25, 3.1, O], m: [9.6, 0, 1.0], f: 64 }, principalArmario: { p: [8.25, 0.4, O], m: [9.6, 4, 1.05], f: 64 }, principalPaso: { p: [8.4, 5.6, O], m: [8.7, 0, 1.15], f: 60 },
  bano1Puerta: { p: [8.6, 4.4, O], m: [10.4, 4.5, 1.35], f: 62 }, bano1: { p: [9.25, 4.1, O], m: [10.1, 6.3, 0.95], f: 68 }, bano1Lavabo: { p: [9.1, 5.4, O], m: [10.4, 4.3, 1.1], f: 64 }, bano2: { p: [5.95, 6.35, O], m: [4.9, 7.9, 0.95], f: 68 }, bano2Lavabo: { p: [4.75, 6.4, O], m: [5.9, 7.8, 0.85], f: 64 },
  terraza: { p: [2.3, -0.5, O], m: [5, -14, 0.6], f: 60 }, terrazaDentro: { p: [2.7, -1.55, O], m: [0.9, 1.2, 1.0], f: 64 }, vistaVentana: { p: [4.7, 1.2, O], m: [5.6, -8, 1.0], f: 55 },
};
