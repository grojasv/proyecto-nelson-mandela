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

## Plantas giradas
No todo está a escuadra. Cualquier objeto con `caja` puede llevar además `giro`, en grados y positivo en sentido horario visto en el plano (de +x hacia +y):
- **La `caja` se escribe sin girar** y el objeto real es esa caja girada `giro` grados alrededor de su centro. `frente`, `bisagra`, `mira`, `de`/`a` y los nombres de los lados se leen también sin girar. Sin `giro` (o 0) todo es como siempre.
- `instalaciones[]`: `giro` gira su cara alrededor de su punto.
- `muros[]`: en lugar de `caja` pueden llevar `poligono` (convexo, cualquier sentido) para los que terminan en ángulo. Su `giro` es la dirección de sus caras largas. Un hueco lleva siempre el `giro` de su muro.
- `techosBajos[]`: `caja` o `poligono`.

El núcleo lo resuelve una sola vez; nadie más gira cajas por su cuenta:
```js
planta(objeto) → [[x,y]…]            // contorno real de cualquier cosa con caja/giro o poligono
aLocal(objeto, [x,y]) → [u,v]        // del plano a los ejes sin girar de su caja
aPlano(objeto, [u,v]) → [x,y]        // al revés
piso.solidos[]      → { muro, tipo, poligono, giro, z, caja? }   // `caja` solo si no está girado
piso.obstaculos()[] → { id, poligono, caja? }
```
Cotas y «entre paredes» salen perpendiculares a una pared que siga los ejes; solo se inclinan entre dos paredes inclinadas. En estas plantas, las dimensiones de una habitación no cuentan sus `techosBajos` (el paso de entrada). El PDF va en A3 a 1:50 o, si no cabe, a 1:75.

**Nelson Mandela no cambia**: con sus datos, la malla de la escena sale idéntica vértice a vértice (su luz ya está horneada), y el plano y las exportaciones también.

## Tipos añadidos para La Femu
- `huecos[].hojas[].tipo`: `corredera` (`de`, `a`, `carril` 0 o 1 desde dentro). `travesano`: altura del travesaño que parte una hoja acristalada. Puertas: `vidrios: n` (paños de vidrio al ácido en columna) y `acabado` (por defecto `lacadoBlanco`).
- Dos ventanas que se juntan en esquina sin pilar llevan `esquina: '<id de la otra>'`: comparten un solo montante.
- `equipamiento[]`: `banera`, `mampara` (`tipoHoja: 'fija' | 'corredera'`), `campana`, `frigorifico`, `torreHorno` (horno y microondas en columna), `lavavajillas`, `celosiaLamas` (pantalla exterior de lamas horizontales), `toldo` (recogido), `climaExterior`, `caldera`, `lavadora`, `barra` (toallero). `armarioEmpotrado` admite `acabado` de madera y `hojas` correderas (`apertura: 'corredera'`).
- `muebles[]`: `taburete`, `mesaAlta`, `comoda`.

## Calle y acabados
- `exterior.suelo`: cota de la calle en metros respecto al piso. `edificios[]`: `{caja, giro?, alto, plantas, color, cada?, balcones?}`, con alto desde la calle, color hexadecimal, separación aproximada entre ventanas en metros y balcones opcionales (booleano). `arboles[]`: `{x,y,alto,tipo?}` desde la calle, tipo `arbol1` o `arbol2`. Se mantiene el formato con `jardin` y `edificio`.
- `espacios[].giro` orienta la textura del suelo en grados sin mover el polígono. `travesano` es la cota desde el suelo terminado. Para la chapa de roble se usa un acabado con `textura: "madera"`.
- `espacios[].paredesDe`: acabado de las paredes de un lado, si cambia: `{ norte|sur|este|oeste: <acabado> }`, según el lado del espacio donde está la pared en el plano. Las demás siguen `paredes`.
- `alturas.zocalo.acabado`: acabado del rodapié (sin él, blanco).

## Variantes (reformas)
`variantes[]`: `{ id, nombre, texto, quita: [ids], pone: { muros, huecos, equipamiento, instalaciones, muebles, espacios }, cambia: { <id>: { …campos } }, obra: { quita: [], pone: [], queda: [], confirmar: [] }, posiciones?, posicionesDe?, inicio? }`. El núcleo da `conVariante(datos, id | null, posición?) → datos` y lo demás trabaja con esos datos. Cada versión y posición lleva su luz en `public/escena/luz/` + `carpetaLuz(datos)` (`<proyecto>/<variante>-<posición>/`). `posiciones`: juegos de cajas para los mismos muebles (`{ id, nombre, texto?, cajas: { <idMueble>: caja } }`; `texto`, una o dos frases de esa posición, sale en «Qué cambia» y en el PDF); `posicionesDe` es su rótulo («Mesa»). De una a otra los muebles solo se trasladan: misma medida y sin giro, porque la escena mueve las mallas y cambia la luz sin rehacerse.
- Las paradas de `recorrido` que cambian llevan `id` y van en `cambia`, como lo demás. `inicio`: parada desde la que se ve la reforma; ahí se empieza al abrir su enlace, y ahí lleva el botón si desde donde se está no se ve. `nombreCorto`: para el botón en móvil.
- `datos.reforma` (solo en una variante): la variante más `posicion`, `quitado` (huecos que se van) y `nuevo` (ids que se ponen). De ahí salen los trazos del plano, el PDF y la capa `REFORMA` del DXF (`src/plano/reforma.js`) y su nombre, `nombreReforma(piso)`.
- Un hueco nuevo de tipo `paso` entre dos estancias las une: `piso.uniones` da su superficie conjunta. Con `junta: true` lleva un perfil donde cambia el suelo y, en la maqueta, lo que queda de muro encima se va con los techos.
- Equipamiento `tiraLed`: tira de luz hacia abajo; `enchufe` es el id del punto al que baja su cable.
- Visor: `?version=<variante>&<posicionesDe en minúsculas>=<posición>`. Lo que no existe abre la versión de hoy. En propuestas y vistas, `reforma: { variante, posicion }`; si falta, es la de hoy. El borrador de medidas es uno por variante y posición. Cambiar de versión con sus botones quita de la dirección el enlace `#p=` con el que se llegó.
- PDF: con reforma, la segunda hoja es «Qué cambia» (texto, posición y las cuatro listas de `obra`); notas y medidas que no quepan van detrás.

## Núcleo (`src/nucleo/piso.js`)
`crearPiso(datos)` → `solidos` (muros con huecos restados), `falsosTechos` (volúmenes: se ven su cara de abajo y también las laterales, p. ej. el escalón entre salón y pasillo, el dintel del paso al baño y el frente sobre el armario), `superficies()`, `areaEspacio(id)`, `superficie(id)` (la que se rotula: suma lo que tenga `parteDe: id`, como el armario empotrado, que no lleva rótulo propio), `espacioEn(x,y)`, `techoEn(x,y)`, `obstaculos({muebles, altura})` (`altura`: hasta dónde estorba lo que cuelga, 1,2 m si no se dice), `mover(desde, hasta, radio, obstaculos)` (colisión), `puntosIman`, `origenDePunto([x,y,z])`, `medir(a,b)` → `{metros, horizontal, vertical, fuente, margen, extremos}`. `num(v, decimales)` da formato español. `cmMargen(m)` da el margen en cm enteros: es la única forma de rotularlo.

## Escena (`src/escena/index.js`)
```js
const escena = await crearEscena(piso, { renderer, calidad: 'alta' | 'media', alProgresar(0..1), comunes? });
escena.comunes            // texturas ya bajadas, para otra escena del mismo proyecto; `destruir({ conservar: true })` no las suelta si queda otra usándolas
escena.prevenir()         // trae la luz de las demás posiciones de la reforma, para que al pedirlas ya esté
escena.guardar()          // suelta la sombra mientras no se ve; se rehace al volver a pintarla
escena.peso               // { propia, comun } en bytes de memoria gráfica, aproximados
escena.ponerPosicion(piso, { deGolpe? }) // otra posición de la misma variante: desliza los muebles y funde a la vez la luz con la de ese sitio (baja solo la luz con muebles: la demás es la misma); `escena.moviendo` mientras dura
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
const plano = crearPlano(contenedor, piso, { alTocarEspacio(id | null), alIrA([x,y]), alMedir(a,b) }); // null: se cierra la ficha o se toca fuera de la vivienda
plano.ponerMuebles(bool); plano.ponerMedidas(medidas); plano.ponerPosicion({x,y,rumbo} | null); plano.midiendo(bool); plano.cerrarFicha(); plano.ajustar(); plano.renovar() /* `piso` ha cambiado de versión por dentro */; plano.destruir();
```
SVG con arrastre, pellizco y rueda. `alIrA` se llama al pulsar «entrar aquí». `rumbo` en radianes, 0 = −y (arriba), positivo en sentido horario.

## Medidas, propuestas y exportaciones
`medida = { id, a: [x,y,z], b: [x,y,z], nota }`: solo puntos; la distancia, la fuente y el margen se recalculan con `piso.medir`.
```js
// src/propuestas/index.js
propuesta = { formato: 'propuesta/1', proyecto, id, nombre, creada, cambiada, notas, medidas: [], vistas: [], cambios: [] }
vista = { id, nombre, modo, camara: { p: [x,y,z], rumbo, cabeceo, distancia? }, muebles: bool }
crearAlmacen(idProyecto, storage = localStorage) → { lista(), leer(id), guardar(p), borrar(id), exportarArchivo(p) → Blob, importarArchivo(texto) → p, enlace(p, urlBase) → string, desdeEnlace(url) → p | null }
montarPanelPropuestas(contenedor, { almacen, capturar() → {medidas, vistas, reforma?}, aplicar(p), nuevaVista() → vista }) → { refrescar(), destruir() }
// src/exportar/index.js  (sin DOM salvo descargar; se cargan al usarse)
exportarDXF(piso, { muebles, medidas }) → string; exportarPDF(piso, { muebles, medidas, nombre }) → Uint8Array; exportarGLB(grupo, { nombre, propuesta }) → Promise<ArrayBuffer>; nombreArchivo(id, propuesta) → string sin extensión; descargar(nombre, datos, tipo)
```
`cambios` queda reservado para reformas futuras (tabiques, muebles, acabados respecto al estado actual); hoy va vacío y se conserva al leer y guardar. Lo que llega por enlace o archivo no es de fiar: se valida y nunca se inserta como HTML.

## Visor (`src/visor/`)
Monta todo en `/<id>/`. Para las pruebas expone `window.visor = { listo: Promise, modo(), irA(modo), estado(), version(), elegirVersion({ variante, posicion }) → Promise, ponerCamara({ p:[x,y,z], R: 3×3 filas (derecha, abajo, delante) en ejes de datos, fovVertical }), medir(a,b) }`.

## Normas
- Español, frases cortas, textos en `src/i18n/es/<seccion>.js`. Estilo y colores de `src/estilo.css`.
- Móvil primero: 360 px de ancho, dedo, 44 px por botón. Sin peticiones a otros servidores, sin analítica.
- Sin datos personales ni comerciales en código, textos, metadatos o commits: nada de nombres, direcciones, planta, precios, marcas ni rutas de este ordenador. Correo de commit: el que ya trae el repositorio.
- El espacio 8 del plano es parte de la cocina, no una estancia aparte.
- Recursos de terceros: solo licencia CC0 o similar, anotados en `AVISOS.md`.
