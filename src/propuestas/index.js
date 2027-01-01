// Propuestas guardadas: almacén y panel de interfaz.
// Contrato:
//   crearAlmacen(idProyecto, storage = localStorage) → { lista, leer, guardar, borrar, exportarArchivo, importarArchivo, enlace, desdeEnlace }
//   montarPanelPropuestas(contenedor, { almacen, capturar, aplicar, nuevaVista }) → { refrescar, destruir }
import textosProp from '../i18n/es/propuestas.js';
import { crearAlmacen, validarPropuesta, migrarPropuesta, generarId, FORMATO_ACTUAL } from './almacen.js';
import { CSS_PROPUESTAS, asegurarEstilo } from './estilo.js';

export { crearAlmacen, validarPropuesta, migrarPropuesta, generarId, FORMATO_ACTUAL };

const t = (clave, datos = {}) =>
  (textosProp[clave] ?? clave).replace(/\{(\w+)\}/g, (_, k) => datos[k] ?? `{${k}}`);

function formatearFecha(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
}

function nombreArchivoSeguro(nombre) {
  const base = (nombre || 'propuesta')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'propuesta'}.json`;
}

function descargarBlob(blob, nombreArchivo) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Monta el panel de propuestas en `contenedor`.
 * Toda inserción de texto del usuario usa exclusivamente `textContent` (nunca `innerHTML`).
 */
export function montarPanelPropuestas(contenedor, {
  almacen,
  capturar,
  aplicar,
  nuevaVista = null,
  alActivar,
} = {}) {
  asegurarEstilo('pr-estilos', CSS_PROPUESTAS);

  let activa = null;
  function seleccionar(p, cargarCampos = true) {
    activa = p;
    if (p && cargarCampos) {
      inpNombre.value = p.nombre;
      txtNotas.value = p.notas;
      vistasBorrador = [...p.vistas];
      pintarVistasBorrador();
    }
    alActivar?.(p);
  }
  let vistasBorrador = [];
  let ultimaBorrada = null;
  let renombrandoId = null;

  const panel = document.createElement('div');
  panel.className = 'pr-panel';

  // Aviso persistente si hay propuestas que esta versión no puede abrir o datos ilegibles
  const avisoCompat = document.createElement('div');
  avisoCompat.className = 'pr-aviso pr-aviso--alerta';
  avisoCompat.setAttribute('role', 'status');
  avisoCompat.hidden = true;

  // Zona de avisos y deshacer
  const aviso = document.createElement('div');
  aviso.className = 'pr-aviso';
  aviso.setAttribute('role', 'status');
  aviso.hidden = true;

  function mostrarAviso(texto, { error = false, deshacer = false, enlaceTexto = null } = {}) {
    aviso.replaceChildren();
    aviso.hidden = false;
    aviso.className = error ? 'pr-aviso pr-aviso--error' : 'pr-aviso';
    const span = document.createElement('span');
    span.textContent = texto;
    aviso.append(span);
    if (deshacer || error) aviso.scrollIntoView({ block: 'center' });

    if (deshacer && ultimaBorrada) {
      const btnDes = document.createElement('button');
      btnDes.type = 'button';
      btnDes.className = 'pr-btn pr-btn--suave';
      btnDes.textContent = t('accion.deshacer');
      btnDes.addEventListener('click', () => {
        try {
          const { propuesta, eraActiva } = ultimaBorrada;
          const recuperada = almacen.guardar(propuesta);
          if (eraActiva) seleccionar(recuperada, false);
          ultimaBorrada = null;
          mostrarAviso(t('aviso.deshecha'));
          refrescar();
        } catch (err) {
          mostrarAviso(err.message || t('error.almacenamiento'), { error: true });
        }
      });
      aviso.append(btnDes);
    }

    if (enlaceTexto) {
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.readOnly = true;
      inp.className = 'pr-input pr-enlace-copia';
      inp.value = enlaceTexto;
      inp.addEventListener('focus', () => inp.select());
      aviso.append(inp);
    }
  }

  // Formulario de propuesta activa / nueva
  const form = document.createElement('section');
  form.className = 'pr-seccion';

  const campoNombre = document.createElement('div');
  campoNombre.className = 'pr-campo';
  const idNombre = generarId('pr-nom');
  const lblNombre = document.createElement('label');
  lblNombre.htmlFor = idNombre;
  lblNombre.textContent = t('nueva.nombre');
  const inpNombre = document.createElement('input');
  inpNombre.id = idNombre;
  inpNombre.type = 'text';
  inpNombre.className = 'pr-input';
  inpNombre.maxLength = 160;
  inpNombre.placeholder = t('nueva.placeholder');
  campoNombre.append(lblNombre, inpNombre);

  const campoNotas = document.createElement('div');
  campoNotas.className = 'pr-campo';
  const idNotas = generarId('pr-not');
  const lblNotas = document.createElement('label');
  lblNotas.htmlFor = idNotas;
  lblNotas.textContent = t('nueva.notas');
  const txtNotas = document.createElement('textarea');
  txtNotas.id = idNotas;
  txtNotas.className = 'pr-textarea';
  txtNotas.maxLength = 8000;
  txtNotas.placeholder = t('nueva.notasPlaceholder');
  campoNotas.append(lblNotas, txtNotas);

  const cajaVistas = document.createElement('div');
  cajaVistas.className = 'pr-vistas';

  function pintarVistasBorrador() {
    cajaVistas.replaceChildren();
    for (const v of vistasBorrador) {
      const chip = document.createElement('span');
      chip.className = 'pr-vista-chip';
      const txt = document.createElement('span');
      txt.textContent = v.nombre || t('nueva.vistaNombre', { n: 1 });
      const q = document.createElement('button');
      q.type = 'button';
      q.className = 'pr-vista-quitar';
      q.setAttribute('aria-label', t('accion.quitarVista'));
      q.textContent = '×';
      q.addEventListener('click', () => {
        vistasBorrador = vistasBorrador.filter((x) => x.id !== v.id);
        pintarVistasBorrador();
      });
      chip.append(txt, q);
      cajaVistas.append(chip);
    }
  }

  const filaForm = document.createElement('div');
  filaForm.className = 'pr-fila';

  const btnGuardar = document.createElement('button');
  btnGuardar.type = 'button';
  btnGuardar.className = 'pr-btn pr-btn--acento';
  btnGuardar.textContent = t('nueva.guardar');
  btnGuardar.addEventListener('click', () => guardarPropuesta(false));

  const btnGuardarComo = document.createElement('button');
  btnGuardarComo.type = 'button';
  btnGuardarComo.className = 'pr-btn';
  btnGuardarComo.textContent = t('nueva.guardarComo');
  btnGuardarComo.hidden = true;
  btnGuardarComo.addEventListener('click', () => guardarPropuesta(true));

  filaForm.append(btnGuardar, btnGuardarComo);

  if (typeof nuevaVista === 'function') {
    const btnVista = document.createElement('button');
    btnVista.type = 'button';
    btnVista.className = 'pr-btn pr-btn--suave';
    btnVista.textContent = t('nueva.vista');
    btnVista.addEventListener('click', () => {
      const v = nuevaVista();
      if (!v) return;
      const conNombre = {
        ...v,
        id: v.id || generarId('v'),
        nombre: v.nombre || t('nueva.vistaNombre', { n: vistasBorrador.length + 1 }),
      };
      vistasBorrador = [...vistasBorrador, conNombre];
      pintarVistasBorrador();
      mostrarAviso(t('aviso.vistaAnadida'));
    });
    filaForm.append(btnVista);
  }

  // Importar archivo
  const inpArchivo = document.createElement('input');
  inpArchivo.type = 'file';
  inpArchivo.accept = '.json,application/json';
  inpArchivo.hidden = true;
  inpArchivo.addEventListener('change', async () => {
    const archivo = inpArchivo.files?.[0];
    inpArchivo.value = '';
    if (!archivo) return;
    try {
      const texto = await archivo.text();
      const imp = almacen.importarArchivo(texto);
      const existente = almacen.leer(imp.id);
      const aGuardar = existente ? { ...imp, id: generarId('p') } : imp;
      const guardada = almacen.guardar(aGuardar);
      seleccionar(guardada);
      aplicar?.(guardada);
      mostrarAviso(t('aviso.importada', { nombre: guardada.nombre }));
      refrescar();
    } catch (err) {
      mostrarAviso(err.message || t('error.archivoLectura'), { error: true });
    }
  });

  const btnImportar = document.createElement('button');
  btnImportar.type = 'button';
  btnImportar.className = 'pr-btn';
  btnImportar.textContent = t('accion.importar');
  btnImportar.addEventListener('click', () => inpArchivo.click());
  filaForm.append(btnImportar, inpArchivo);

  form.append(campoNombre, campoNotas, cajaVistas, filaForm);

  // Lista de propuestas guardadas
  const listaUl = document.createElement('ul');
  listaUl.className = 'pr-lista';

  panel.append(avisoCompat, aviso, form, listaUl);
  contenedor.append(panel);

  function propuestaActual(comoNueva) {
    const estado = capturar?.() ?? { medidas: [], vistas: [] };
    const existente = !comoNueva && activa;
    const vistasFinales = activa || vistasBorrador.length ? vistasBorrador : (estado.vistas ?? []);
    return existente
      ? {
          ...existente,
          nombre: inpNombre.value.trim() || existente.nombre,
          notas: txtNotas.value,
          medidas: estado.medidas ?? [],
          vistas: vistasFinales,
          reforma: estado.reforma, // la versión del piso; la de hoy no se apunta
        }
      : {
          formato: FORMATO_ACTUAL,
          proyecto: almacen.idProyecto,
          id: generarId('p'),
          nombre: inpNombre.value.trim() || t('nombre.sinNombre'),
          notas: txtNotas.value,
          medidas: estado.medidas ?? [],
          vistas: vistasFinales,
          cambios: [],
          reforma: estado.reforma,
        };
  }

  function guardarPropuesta(comoNueva) {
    const base = propuestaActual(comoNueva);
    try {
      const guardada = almacen.guardar(base);
      const huboConflicto = Boolean(activa && !comoNueva && guardada.id !== activa.id);
      seleccionar(guardada);
      alternativas.hidden = true;
      mostrarAviso(huboConflicto ? t('aviso.conflicto') : t('aviso.guardada'));
      refrescar();
    } catch (err) {
      mostrarAviso(err.message || t('error.almacenamiento'), { error: true });
      alternativas.hidden = false;
    }
  }

  const alternativas = document.createElement('div');
  alternativas.className = 'pr-fila';
  alternativas.hidden = true;
  form.prepend(alternativas);
  function alternativa(clave, accion) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pr-btn';
    b.textContent = t(clave);
    b.onclick = () => accion(propuestaActual(false));
    alternativas.append(b);
  }
  alternativa('accion.exportar', descargar);
  alternativa('accion.compartir', compartirEnlace);

  function descargar(p) {
    try {
      descargarBlob(almacen.exportarArchivo(p), nombreArchivoSeguro(p.nombre));
    } catch (err) {
      mostrarAviso(err.message || t('error.datos'), { error: true });
    }
  }

  async function compartirEnlace(p) {
    let url;
    try {
      const base = typeof window !== 'undefined' ? window.location.href : '';
      url = almacen.enlace(p, base);
    } catch (err) {
      mostrarAviso(err.message || t('error.enlace'), { error: true });
      return;
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: p.nombre, url });
        mostrarAviso(t('aviso.compartida'));
        return;
      } catch (err) {
        if (err?.name === 'AbortError') { mostrarAviso(t('aviso.enlaceListo'), { enlaceTexto: url }); return; }
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        mostrarAviso(t('aviso.enlaceCopiado'));
        return;
      } catch {
        // Fallback a campo seleccionable
      }
    }
    mostrarAviso(t('aviso.enlaceListo'), { enlaceTexto: url });
  }

  function actualizarAvisoCompat() {
    const est = almacen.estado?.();
    if (!est || est.error) {
      avisoCompat.hidden = true;
      return;
    }
    if (est.ilegible) {
      avisoCompat.textContent = t('aviso.datosIlegibles');
      avisoCompat.hidden = false;
    } else if (est.noCompatibles === 1) {
      avisoCompat.textContent = t('aviso.noCompatibleUna');
      avisoCompat.hidden = false;
    } else if (est.noCompatibles > 1) {
      avisoCompat.textContent = t('aviso.noCompatibles', { n: est.noCompatibles });
      avisoCompat.hidden = false;
    } else {
      avisoCompat.hidden = true;
    }
  }

  function refrescar() {
    actualizarAvisoCompat();
    const items = almacen.lista();
    const existe = items.some((x) => x.id === activa?.id);
    btnGuardar.textContent = existe ? t('nueva.actualizar') : t('nueva.guardar');
    btnGuardarComo.hidden = !existe;

    listaUl.replaceChildren();
    if (!items.length) {
      const li = document.createElement('li');
      const p = document.createElement('p');
      p.className = 'pr-vacia';
      p.textContent = t('lista.vacia');
      li.append(p);
      listaUl.append(li);
      return;
    }

    for (const p of items) {
      const li = document.createElement('li');
      li.className = p.id === activa?.id ? 'pr-item pr-item--activa' : 'pr-item';
      li.dataset.id = p.id;

      const cab = document.createElement('div');
      cab.className = 'pr-item-cab';

      if (renombrandoId === p.id) {
        const renForm = document.createElement('div');
        renForm.className = 'pr-renombrar';
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'pr-input';
        inp.value = p.nombre;
        inp.maxLength = 160;
        const ok = document.createElement('button');
        ok.type = 'button';
        ok.className = 'pr-btn pr-btn--acento';
        ok.textContent = t('accion.confirmar');
        const canc = document.createElement('button');
        canc.type = 'button';
        canc.className = 'pr-btn';
        canc.textContent = t('accion.cancelar');

        ok.addEventListener('click', () => {
          try {
            const actual = almacen.leer(p.id) ?? p;
            const nuevoNombre = inp.value.trim() || actual.nombre;
            const guardada = almacen.guardar({ ...actual, nombre: nuevoNombre });
            if (activa?.id === guardada.id) {
              seleccionar(guardada, false);
              inpNombre.value = guardada.nombre;
            }
            renombrandoId = null;
            mostrarAviso(t('aviso.renombrada'));
            refrescar();
          } catch (err) {
            mostrarAviso(err.message || t('error.almacenamiento'), { error: true });
          }
        });
        canc.addEventListener('click', () => { renombrandoId = null; refrescar(); });
        renForm.append(inp, ok, canc);
        li.append(renForm);
      } else {
        const h4 = document.createElement('h4');
        h4.className = 'pr-item-nombre';
        h4.textContent = p.nombre;
        cab.append(h4);
        if (p.id === activa?.id) {
          const ins = document.createElement('span');
          ins.className = 'pr-item-insignia';
          ins.textContent = t('lista.activa');
          cab.append(ins);
        }
        li.append(cab);
      }

      const meta = document.createElement('div');
      meta.className = 'pr-item-meta';
      const nMed = p.medidas.length;
      const nVis = p.vistas.length;
      const spanMed = document.createElement('span');
      spanMed.textContent = nMed === 1 ? t('lista.medidaUna') : t('lista.medidas', { n: nMed });
      const spanVis = document.createElement('span');
      spanVis.textContent = nVis === 1 ? t('lista.vistaUna') : t('lista.vistas', { n: nVis });
      const spanFecha = document.createElement('span');
      spanFecha.textContent = formatearFecha(p.cambiada);
      meta.append(spanMed, spanVis, spanFecha);
      li.append(meta);

      if (p.notas) {
        const pn = document.createElement('p');
        pn.className = 'pr-item-notas';
        pn.textContent = p.notas;
        li.append(pn);
      }

      const acciones = document.createElement('div');
      acciones.className = 'pr-fila';

      const crearAcc = (texto, cls, fn) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = cls ? `pr-btn ${cls}` : 'pr-btn';
        b.textContent = texto;
        b.addEventListener('click', fn);
        return b;
      };

      acciones.append(
        crearAcc(t('accion.abrir'), 'pr-btn--acento', () => {
          seleccionar(p);
          aplicar?.(p);
          mostrarAviso(t('aviso.cargada', { nombre: p.nombre }));
          refrescar();
        }),
        crearAcc(t('accion.compartir'), '', () => compartirEnlace(p)),
        crearAcc(t('accion.exportar'), '', () => descargar(p)),
        crearAcc(t('accion.duplicar'), '', () => {
          try {
            const copia = {
              ...p,
              id: generarId('p'),
              nombre: t('copia.sufijo', { nombre: p.nombre }),
              creada: new Date().toISOString(),
            };
            almacen.guardar(copia);
            mostrarAviso(t('aviso.duplicada'));
            refrescar();
          } catch (err) {
            mostrarAviso(err.message || t('error.almacenamiento'), { error: true });
          }
        }),
        crearAcc(t('accion.renombrar'), '', () => {
          renombrandoId = p.id;
          refrescar();
        }),
        crearAcc(t('accion.borrar'), 'pr-btn--peligro', () => {
          try {
            almacen.borrar(p.id);
            ultimaBorrada = { propuesta: p, eraActiva: activa?.id === p.id };
            if (ultimaBorrada.eraActiva) seleccionar(null);
            mostrarAviso(t('aviso.borrada', { nombre: p.nombre }), { deshacer: true });
            refrescar();
          } catch (err) {
            mostrarAviso(err.message || t('error.almacenamiento'), { error: true });
          }
        }),
      );

      li.append(acciones);
      listaUl.append(li);
    }
  }

  const alCambiarStorage = (ev) => {
    if (!ev.key || !almacen.claveStorage || ev.key === almacen.claveStorage) {
      refrescar();
    }
  };
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', alCambiarStorage);
  }

  refrescar();

  return {
    refrescar, seleccionar,
    get activa() { return activa; },
    destruir() {
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('storage', alCambiarStorage);
      }
      panel.remove();
    },
  };
}
