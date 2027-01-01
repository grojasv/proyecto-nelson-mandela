// Lógica pura de resumen de proyectos para la portada (sin DOM ni Vite glob, reutilizable en tests).
import { crearPiso } from '../nucleo/piso.js';

/** Calcula los indicadores principales de un proyecto a partir de su piso.json. */
export function resumirProyecto(entrada, datosPiso) {
  const piso = crearPiso(datosPiso);
  const sup = piso.superficies();
  const terrazas = datosPiso.espacios.filter((e) => e.exterior);
  const m2Terraza = terrazas.reduce((acc, e) => acc + piso.areaEspacio(e.id), 0);
  const numEstancias = datosPiso.espacios.filter((e) => !e.parteDe && !e.exterior).length;

  return {
    id: entrada.id,
    nombre: entrada.nombre || datosPiso.proyecto?.nombre || entrada.id,
    resumen: entrada.resumen || datosPiso.proyecto?.subtitulo || '',
    tipo: entrada.tipo || '',
    estado: entrada.estado || '',
    ruta: `./${encodeURIComponent(entrada.id)}/`,
    m2Interior: sup.totalInterior,
    m2Terraza,
    variosExteriores: terrazas.length > 1,
    numEstancias,
    piso,
  };
}
