# Herramientas de la escena

La malla se genera en el navegador a partir de `piso.json` (`src/escena/`). Lo que se descarga son texturas, una planta y la luz horneada. Si cambian los datos o la malla, hay que volver a hornear: el test «la luz horneada corresponde a esta malla» avisa.

Hace falta Python con `bpy` (Blender 4.5), `numpy`, `opencv-python` y `Pillow`. Las rutas van por variables de entorno; no se guardan aquí.

```sh
export RECURSOS=<carpeta con t/ (texturas) y m/ (modelos) de Poly Haven>
export CIELO=<kloofendal_48d_partly_cloudy_puresky en .hdr, de Poly Haven>
T=<carpeta de trabajo fuera del repositorio>
python -I herramientas/texturas.py                                   # texturas y cielo → public/escena
scripts/turno.sh python -I herramientas/plantas.py                   # planta y láminas de árboles
node herramientas/exportar-luz.mjs nelson-mandela $T                 # malla para el horno
scripts/turno.sh python -I herramientas/horno.py $T 192              # Cycles: cielo, sol y focos por separado
python -I herramientas/mezclar.py $T                                 # mezcla y escribe public/escena/luz/<proyecto>
scripts/turno.sh node herramientas/capturas.mjs capturas todas ambos # vistas fijas
PROYECTO=la-femu scripts/turno.sh node herramientas/capturas.mjs capturas todas ambos # lo mismo, de otro proyecto
scripts/turno.sh node herramientas/fallos.mjs                        # corta descargas: la escena debe abrirse igual
```

Una reforma se hornea aparte, una vez por posición, y va a su carpeta:

```sh
node herramientas/exportar-luz.mjs la-femu cocina-abierta isla $T    # → public/escena/luz/la-femu/cocina-abierta-isla
EXTRA='&variante=cocina-abierta&posicion=isla' PROYECTO=la-femu scripts/turno.sh node herramientas/capturas.mjs capturas abiertaCocina,abiertaSalon amueblado
```

- `texturas.py public/escena suelo` rehace solo ese grupo (`suelo`, `losas`, `telas`, `exterior`, `cielo`).
- `mezclar.py` cambia la fuerza del cielo, el sol y los focos sin volver a hornear.
- `horno.py $T 192 vacio-fijo` rehace solo las pasadas cuyo nombre contiene ese texto (`vacio-fijo-cartas-sol`, `amueblado-mueble`…). Así se puede partir el horneado en tandas y soltar el turno entre una y otra. En otro equipo: `GPU=CUDA`, `OPTIX`, `HIP`…
- `SOLO_LIMPIAR=1 … horno.py $T` repite solo el filtro de ruido sobre lo ya horneado.
- `herramientas/escena.html` (con `npm run dev`) es la página de prueba: cámara orbital y las vistas de `vistas.js`. Parámetros: `?vista=cocina&calidad=media&limpia`.
- El sol directo no está en el mapa: lo dibuja three.js con una sombra que solo se rehace al poner o quitar muebles. El mapa lleva cielo, rebotes y focos.
- Los mapas van sin pérdida y con el brillo en 12 bits repartido entre rojo y verde; el azul guarda lo cálido o frío. No se pueden recomprimir como una foto: saldrían escalones.
- Si la luz no casa con la malla, la escena usa un ambiente aproximado y avisa en la consola del navegador. Sirve para trabajar, no para publicar.
- Los colores salen de `acabados` en los datos. `RETOQUE` (`src/escena/tintes.js`) solo compensa lo que el revelado aclara y enfría el suelo.
- Si un archivo no llega, se reintenta y luego se sustituye: color liso por textura, ambiente aproximado por mapa de luz, y sin planta ni árboles si faltan los suyos (`src/escena/descarga.js`).
