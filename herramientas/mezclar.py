"""Mezcla las pasadas del horno y escribe los mapas de luz que descarga la web. Uso:
  python -I herramientas/mezclar.py <carpeta de trabajo> [public/escena/luz/<proyecto>]
Cambiar aquí la fuerza del cielo, el sol o los focos no obliga a hornear otra vez."""
import sys, os, json, math, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cartas import rects, validos, completar, completar_vertices, suavizar_vertices, pulir

DIR = sys.argv[1]; info = json.load(open(f'{DIR}/info.json')); RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAL = sys.argv[2] if len(sys.argv) > 2 else f"{RAIZ}/public/escena/luz/{info['id']}"; os.makedirs(SAL, exist_ok=True)
BAJO, PASOS = -7.0, 9.5                       # escala logarítmica: de 2^-7 a 2^2.5
CIELO = np.array([1.0, 1.0, 0.98]); GRIS_CIELO = 0.6  # el blanco de la cámara: el cielo tiñe menos de azul
SOL, COLOR_SOL = 11.0, np.array([1.0, 0.95, 0.88]); TINTE = 0.12  # cuánto queda del color que rebota de suelos y muebles: la cámara equilibra el blanco
FOCOS, COLOR_FOCOS = 0.6, np.array([1.0, 0.985, 0.96]); FRIO = np.array([0.985, 1.0, 1.02])  # la sombra de dentro, blanca y algo fría

GRIS = np.array([0.2126, 0.7152, 0.0722], 'f4')
def pasada(estado, k, cual, p):
    f = f'{DIR}/{estado}-{k}-{cual}-{p}.npy'; return np.load(f).astype('f4') if os.path.exists(f) else 0.0
def luz(estado, k, cual):
    c = pasada(estado, k, cual, 'cielo'); y = c @ GRIS; c = c * (1 - GRIS_CIELO) + y[..., None] * GRIS_CIELO
    r = np.maximum(c * CIELO + pasada(estado, k, cual, 'sol') * SOL * COLOR_SOL + pasada(estado, k, cual, 'focos') * FOCOS * COLOR_FOCOS, 0); y = (r @ GRIS)[..., None]
    return r if k == 'ext' else (y + (r - y) * TINTE) * FRIO
def codificar_mapa(x):
    """r y g: brillo logarítmico en 12 bits repartido en dos bytes (se filtran bien porque se suman). b: cálido o frío. Sin pérdida: con 8 bits o JPEG se ven escalones."""
    g = np.maximum(x[..., 1], 1e-6); v = np.clip((np.log2(g) - BAJO) / PASOS, 0, 1)
    n = np.clip(np.round(v * 4095), 0, 4095).astype('u2') * 16; k = np.log2(np.maximum(x[..., 0], 1e-6) / np.maximum(x[..., 2], 1e-6)) / 2
    return np.dstack([n >> 8, n & 255, np.clip(np.round((k + 1) * 127.5), 0, 255)]).astype('u1')
def codificar(x): return np.clip((np.log2(np.maximum(x, 1e-6)) - BAJO) / PASOS, 0, 1)

def luz_salas(m, a, sitio):
    """Luz típica (media geométrica) de las paredes a la vista de cada estancia: de ahí sale la exposición. Lo tapado por muebles fijos queda fuera por oscuro."""
    s = {}
    for (x, y, w, h), e in zip(sitio, a['espacios']):
        if e: s.setdefault(e, []).append((m[y:y + h, x:x + w] @ GRIS).ravel())
    r = {}
    for e, q in s.items(): l = np.concatenate(q); l = l[l > 0.05 * np.percentile(l, 95)]; r[e] = round(float(np.exp(np.log(l).mean())), 4)
    return r
salas = {}
for estado, ks in (('vacio', ('fijo', 'ext')), ('amueblado', ('fijo', 'mueble'))):
    for k in ks:
        a = info['atlas'][k]; nombre = k if k != 'fijo' else f'fijo-{estado}'
        sitio = rects(f'{DIR}/{k}-sitio.bin'); crudo = luz(estado, k, 'cartas'); ok = validos(crudo, sitio); m = pulir(completar(crudo, sitio, ok), sitio, 2.2 if k != 'ext' else 0)
        Image.fromarray(codificar_mapa(m)).save(f'{SAL}/{nombre}.webp', lossless=True, quality=100, method=6)
        if k == 'fijo': salas[estado] = luz_salas(crudo, a, sitio)
        if k == 'fijo': Image.fromarray(codificar_mapa(np.exp2(cv2.resize(np.log2(np.maximum(m, 1e-6)), (1024, 1024), interpolation=cv2.INTER_AREA)))).save(f'{SAL}/{nombre}-media.webp', lossless=True, quality=100, method=6)
        s = luz(estado, k, 'sueltos').reshape(-1, 3)[: a['sueltos']]; v = np.fromfile(f'{DIR}/{k}-sueltos.bin', '<f4').reshape(-1, 6); pieza = np.fromfile(f'{DIR}/{k}-sueltos-pieza.bin', '<i4'); s = completar_vertices(s, v[:, :3], pieza)
        s = codificar(suavizar_vertices(s, v[:, :3], v[:, 3:], pieza) if k != 'ext' else s); (s * 255 + 0.5).astype('u1').tofile(f'{SAL}/{nombre}.bin')
for k in info['atlas']: open(f'{SAL}/{k}-sitio.bin', 'wb').write(open(f'{DIR}/{k}-sitio.bin', 'rb').read())
json.dump({'huella': info['huella'], 'bajo': BAJO, 'pasos': PASOS, 'sol': {'fuerza': SOL, 'color': COLOR_SOL.tolist()}, 'salas': salas, 'atlas': {k: {q: v for q, v in a.items() if q != 'espacios'} for k, a in info['atlas'].items()}}, open(f'{SAL}/luz.json', 'w'))
print(salas); print({f: os.path.getsize(f'{SAL}/{f}') // 1024 for f in sorted(os.listdir(SAL))}, 'KB')
