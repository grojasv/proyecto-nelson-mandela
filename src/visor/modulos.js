// Las ramas del plano y la escena se pueden integrar por separado.
const modulos = import.meta.glob(['../escena/index.js','../plano/index.js','../propuestas/index.js','../exportar/index.js']);
const provisionales = import.meta.glob('./provisional/*.js');
export const cargar = nombre => (modulos['../'+nombre+'/index.js'] ?? provisionales['./provisional/'+nombre+'.js'])?.();
