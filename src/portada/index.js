// Portada en '/': lista sobria de proyectos desde proyectos/indice.json con miniatura SVG generada de sus datos.
import '../plano/plano.css';
import './portada.css';
import indice from '../../proyectos/indice.json';
import { num } from '../nucleo/piso.js';
import { crearMiniaturaPlano } from '../plano/dibujo.js';
import textosPortada from '../i18n/es/portada.js';
import { resumirProyecto } from './datos.js';

const datosPorRuta = import.meta.glob('../../proyectos/*/*.json', { eager: true, import: 'default' });

const t = (clave, datos = {}) =>
  (textosPortada[clave] ?? clave).replace(/\{(\w+)\}/g, (_, k) => datos[k] ?? `{${k}}`);

function obtenerDatosProyecto(entrada) {
  const archivo = entrada.datos || 'piso.json';
  const clave = `../../proyectos/${entrada.id}/${archivo}`;
  return datosPorRuta[clave] ?? null;
}

export function montarPortada(contenedor) {
  const proyectos = [];
  for (const entrada of indice) {
    const datos = obtenerDatosProyecto(entrada);
    if (!datos) continue;
    proyectos.push(resumirProyecto(entrada, datos));
  }

  const pagina = document.createElement('div');
  pagina.className = 'pt-pagina';

  // Cabecera editorial
  const cab = document.createElement('header');
  cab.className = 'pt-cabecera';

  const marca = document.createElement('div');
  marca.className = 'pt-marca';
  const marcaIzq = document.createElement('span');
  marcaIzq.className = 'pt-marca-izq';
  const imgIcono = document.createElement('img');
  imgIcono.src = '/icono.svg';
  imgIcono.alt = '';
  imgIcono.className = 'pt-marca-simbolo';
  imgIcono.width = 22;
  imgIcono.height = 22;
  const txtMarca = document.createElement('span');
  txtMarca.textContent = t('marca');
  marcaIzq.append(imgIcono, txtMarca);

  const marcaDer = document.createElement('span');
  marcaDer.textContent = t('proyecto.escala');
  marca.append(marcaIzq, marcaDer);

  const h1 = document.createElement('h1');
  h1.className = 'pt-titulo';
  h1.textContent = t('titulo');

  const sub = document.createElement('p');
  sub.className = 'pt-subtitulo';
  sub.textContent = t('subtitulo');

  cab.append(marca, h1, sub);

  // Listado de proyectos
  const main = document.createElement('main');
  main.className = 'pt-cuerpo';

  const listaCab = document.createElement('div');
  listaCab.className = 'pt-lista-cab';
  const h2 = document.createElement('h2');
  h2.className = 'pt-lista-titulo';
  h2.textContent = t('proyectos.titulo');
  const cuenta = document.createElement('p');
  cuenta.className = 'pt-lista-cuenta';
  cuenta.textContent = proyectos.length === 1
    ? t('proyectos.uno')
    : t('proyectos.varios', { n: proyectos.length });
  listaCab.append(h2, cuenta);
  main.append(listaCab);

  if (!proyectos.length) {
    const vacio = document.createElement('p');
    vacio.className = 'pt-vacio';
    vacio.textContent = t('proyectos.vacio');
    main.append(vacio);
  } else {
    const ul = document.createElement('ul');
    ul.className = 'pt-lista';

    proyectos.forEach((proj, idx) => {
      const li = document.createElement('li');
      li.className = 'pt-proyecto';

      // Miniatura arquitectónica SVG real
      const lamina = document.createElement('a');
      lamina.className = 'pt-lamina';
      lamina.href = proj.ruta;
      lamina.setAttribute('aria-label', `${proj.nombre} — ${t('proyecto.abrir')}`);
      const svgMini = crearMiniaturaPlano(proj.piso, { ariaLabel: proj.nombre });
      const pieLam = document.createElement('span');
      pieLam.className = 'pt-lamina-pie';
      pieLam.textContent = t('proyecto.escala');
      lamina.append(svgMini, pieLam);

      // Ficha editorial del proyecto
      const info = document.createElement('div');
      info.className = 'pt-info';

      const etiquetas = document.createElement('div');
      etiquetas.className = 'pt-etiquetas';
      const numSpan = document.createElement('span');
      numSpan.className = 'pt-num';
      numSpan.textContent = String(idx + 1).padStart(2, '0');
      etiquetas.append(numSpan);
      for (const etiq of [proj.tipo, proj.estado].filter(Boolean)) {
        const sep = document.createElement('span');
        sep.className = 'pt-sep';
        sep.textContent = '/';
        const sp = document.createElement('span');
        sp.textContent = etiq;
        etiquetas.append(sep, sp);
      }

      const h3 = document.createElement('h3');
      h3.className = 'pt-nombre';
      const linkTit = document.createElement('a');
      linkTit.href = proj.ruta;
      linkTit.textContent = proj.nombre;
      h3.append(linkTit);

      const res = document.createElement('p');
      res.className = 'pt-resumen';
      res.textContent = proj.resumen;

      const dl = document.createElement('dl');
      dl.className = 'pt-metricas';
      const ponerMetrica = (etiq, valor) => {
        const div = document.createElement('div');
        div.className = 'pt-metrica';
        const dt = document.createElement('dt');
        dt.textContent = etiq;
        const dd = document.createElement('dd');
        dd.textContent = valor;
        div.append(dt, dd);
        dl.append(div);
      };
      ponerMetrica(t('proyecto.util'), `${num(proj.m2Interior, 2)} m²`);
      ponerMetrica(t('proyecto.terraza'), proj.m2Terraza > 0 ? `${num(proj.m2Terraza, 2)} m²` : '—');
      ponerMetrica(t('proyecto.estancias'), String(proj.numEstancias));

      const acc = document.createElement('div');
      acc.className = 'pt-acciones';
      const btn = document.createElement('a');
      btn.className = 'pt-enlace';
      btn.href = proj.ruta;
      btn.textContent = `${t('proyecto.abrir')} →`;
      acc.append(btn);

      info.append(etiquetas, h3, res, dl, acc);
      li.append(lamina, info);
      ul.append(li);
    });

    main.append(ul);
  }

  // Pie sobrio
  const pie = document.createElement('footer');
  pie.className = 'pt-pie';
  const notaPie = document.createElement('p');
  notaPie.textContent = t('pie.nota');
  pie.append(notaPie);

  pagina.append(cab, main, pie);
  contenedor.replaceChildren(pagina);
}

const raiz = document.getElementById('portada');
if (raiz) montarPortada(raiz);
