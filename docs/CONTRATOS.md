# Contratos entre las partes

Un archivo de datos por proyecto (`proyectos/<id>/piso.json`) es la única fuente de verdad. El 3D, el plano, las superficies y las exportaciones salen de él a través de `src/nucleo/piso.js`. **Ninguna parte escribe medidas propias del piso en su código.** Si falta un dato, se pide para el archivo.

## Ejes y unidades
Metros. En los datos: `x` a la derecha del plano, `y` hacia abajo del plano (de la fachada con ventanas hacia el acceso), `z` altura sobre el suelo terminado. «norte» = arriba del plano (−y), «sur» = +y, «este» = +x, «oeste» = −x; no son los geográficos.
En Three.js: `(X, Y, Z) = (x, z, y)`. Es una terna a derechas, sin espejos. En DXF: `(x, −y)`.

## Datos (`piso/1`)
- `espacios[]`: polígono interior, `techo.z` (falso techo si es menor que `alturas.libre`), `techosBajos[]`, `suelo` y `paredes` (claves de `acabados`).
- `muros[]`: `caja: [x0,y0,x1,y1]` y `z: [z0,z1]`, sin solapes. `tipo`: fachada, medianera, tabique, pilar o macizo. `tiposDeMuro` explica cada uno.
- `huecos[]`: caja que se resta a su `muro`. `une: [espacio, espacio|null]`. `hojas[]`: fijas o abatibles. En ventanas y balconeras `de`/`a` son coordenadas absolutas a lo largo del muro; en puertas, `ancho`/`alto`. `bisagra`: lado de la hoja donde están las bisagras; `apertura` en grados (0 = cerrada). `cajon`: alto del cajón de persiana, incluido en `z`. `tapeta`: ancho del marco visto por fuera del hueco.
- `equipamiento[]`: lo fijo (cocina, baños, barandilla, armario). `instalaciones[]`: puntos en la pared o el techo; `mira` es hacia dónde da su cara. `muebles[]`: lo que quita y pone el botón; `caja` es su huella, `frente` hacia dónde mira.
- `fuente` (`foto`, `plano`, `tabla`, `supuesto`) y `margen` (m): de dónde sale cada medida.

## Núcleo (`src/nucleo/piso.js`)
`crearPiso(datos)` → `solidos` (muros con huecos restados), `falsosTechos` (volúmenes: se ven su cara de abajo y también las laterales, p. ej. el escalón entre salón y pasillo, el dintel del paso al baño y el frente sobre el armario), `superficies()`, `areaEspacio(id)`, `superficie(id)` (la que se rotula: suma lo que tenga `parteDe: id`, como el armario empotrado, que no lleva rótulo propio), `espacioEn(x,y)`, `techoEn(x,y)`, `obstaculos({muebles})`, `mover(desde, hasta, radio, obstaculos)` (colisión), `puntosIman`, `origenDePunto([x,y,z])`, `medir(a,b)` → `{metros, horizontal, vertical, fuente, margen, extremos}`. `num(v, decimales)` da formato español. `cmMargen(m)` da el margen en cm enteros: es la única forma de rotularlo.

## Escena (`src/escena/index.js`)
```js
const escena = await crearEscena(piso, { renderer, calidad: 'alta' | 'media', alProgresar(0..1) });
escena.raiz               // THREE.Group: se añade a la escena del visor (incluye luces, cielo y exterior)
escena.ponerMuebles(bool) // también cambia lo que dependa de ello (sombras, mapas de luz)
escena.verTechos(bool)    // false en casa de muñecas: fuera techos y falsos techos
escena.modo('dentro' | 'maqueta') // exterior, niebla, etc.
escena.medibles           // Object3D[] contra los que lanzar el rayo de medir (sin vidrios ni exterior)
escena.actualizar(dt, camara)
escena.paraExportar({ muebles }) // THREE.Group limpio en metros, sin exterior ni luces, con nombres = id de los datos
escena.destruir()
```
Configura también lo que necesite en `renderer` (espacio de color, tono, sombras). No crea lienzo, cámara ni bucle.

## Plano 2D (`src/plano/index.js`)
```js
const plano = crearPlano(contenedor, piso, { alTocarEspacio(id), alIrA([x,y]), alMedir(a,b) });
plano.ponerMuebles(bool); plano.ponerMedidas(medidas); plano.ponerPosicion({x,y,rumbo} | null); plano.midiendo(bool); plano.ajustar(); plano.destruir();
```
SVG con arrastre, pellizco y rueda. `alIrA` se llama al pulsar «entrar aquí». `rumbo` en radianes, 0 = −y (arriba), positivo en sentido horario.

## Medidas, propuestas y exportaciones
`medida = { id, a: [x,y,z], b: [x,y,z], nota }`: solo puntos; la distancia, la fuente y el margen se recalculan con `piso.medir`.
```js
// src/propuestas/index.js
propuesta = { formato: 'propuesta/1', proyecto, id, nombre, creada, cambiada, notas, medidas: [], vistas: [], cambios: [] }
vista = { id, nombre, modo, camara: { p: [x,y,z], rumbo, cabeceo, distancia? }, muebles: bool }
crearAlmacen(idProyecto, storage = localStorage) → { lista(), leer(id), guardar(p), borrar(id), exportarArchivo(p) → Blob, importarArchivo(texto) → p, enlace(p, urlBase) → string, desdeEnlace(url) → p | null }
montarPanelPropuestas(contenedor, { almacen, capturar() → {medidas, vistas}, aplicar(p), nuevaVista() → vista }) → { refrescar(), destruir() }
// src/exportar/index.js  (sin DOM salvo descargar; se cargan al usarse)
exportarDXF(piso, { muebles, medidas }) → string; exportarPDF(piso, { muebles, medidas, nombre }) → Uint8Array; exportarGLB(grupo, { nombre, propuesta }) → Promise<ArrayBuffer>; nombreArchivo(id, propuesta) → string sin extensión; descargar(nombre, datos, tipo)
```
`cambios` queda reservado para reformas futuras (tabiques, muebles, acabados respecto al estado actual); hoy va vacío y se conserva al leer y guardar. Lo que llega por enlace o archivo no es de fiar: se valida y nunca se inserta como HTML.

## Visor (`src/visor/`)
Monta todo en `/<id>/`. Para las pruebas expone `window.visor = { listo: Promise, modo(), irA(modo), estado(), ponerCamara({ p:[x,y,z], R: 3×3 filas (derecha, abajo, delante) en ejes de datos, fovVertical }), medir(a,b) }`.

## Normas
- Español, frases cortas, textos en `src/i18n/es/<seccion>.js`. Estilo y colores de `src/estilo.css`.
- Móvil primero: 360 px de ancho, dedo, 44 px por botón. Sin peticiones a otros servidores, sin analítica.
- Sin datos personales ni comerciales en código, textos, metadatos o commits: nada de nombres, direcciones, planta, precios, marcas ni rutas de este ordenador. Correo de commit: el que ya trae el repositorio.
- El espacio 8 del plano es parte de la cocina, no una estancia aparte.
- Recursos de terceros: solo licencia CC0 o similar, anotados en `AVISOS.md`.
