// Textos por idioma y sección: src/i18n/<idioma>/<seccion>.js exporta un objeto plano clave → texto.
// Uso: const t = textos('visor'); t('medir.titulo'); t('medir.margen', { cm: 4 }) sustituye {cm}.
const modulos = import.meta.glob('./*/*.js', { eager: true, import: 'default' });
export const idioma = 'es';
export const textos = (seccion) => {
  const tabla = modulos[`./${idioma}/${seccion}.js`] ?? {};
  return (clave, datos = {}) => (tabla[clave] ?? clave).replace(/\{(\w+)\}/g, (_, k) => datos[k] ?? `{${k}}`);
};
