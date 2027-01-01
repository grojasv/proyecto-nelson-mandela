import { readFileSync } from 'node:fs';
import indice from '../proyectos/indice.json' with { type: 'json' };
import { crearPiso } from '../src/nucleo/piso.js';

export const proyectos = indice.map(entrada => {
  const ruta = new URL(`../proyectos/${entrada.id}/${entrada.datos ?? 'piso.json'}`, import.meta.url);
  const datos = JSON.parse(readFileSync(ruta, 'utf8'));
  return { entrada, datos, piso: crearPiso(datos) };
});
