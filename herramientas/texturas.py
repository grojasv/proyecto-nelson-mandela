"""Reduce y compone las texturas de la escena. Uso:
  RECURSOS=<carpeta polyhaven> CIELO=<cielo .hdr> python -I herramientas/texturas.py [public/escena] [suelo losas telas exterior cielo]
Con nombres al final rehace solo esos grupos.
Las medias de color quedan en texturas.json: la escena tiñe cada textura con el color de los datos."""
import os, sys, json, numpy as np, cv2
from PIL import Image

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAL = sys.argv[1] if len(sys.argv) > 1 else os.path.join(RAIZ, 'public', 'escena')
REC = os.environ['RECURSOS']; os.makedirs(SAL, exist_ok=True)
SOLO = set(sys.argv[2:]); toca = lambda g: not SOLO or g in SOLO
rng = np.random.default_rng(7); medias = json.load(open(f'{SAL}/texturas.json')) if SOLO else {}
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)

def leer(t, canal='Diffuse'):
    return cv2.cvtColor(cv2.imread(f'{REC}/t/{t}/{canal}.jpg'), cv2.COLOR_BGR2RGB).astype('f4') / 255
def reducir(a, w, h=None): return cv2.resize(a, (w, h or w), interpolation=cv2.INTER_AREA)
def guardar(nombre, a, q=80, media=True):
    a = np.clip(a, 0, 1)
    if media: medias[nombre] = [round(float(v), 4) for v in lin(a[..., :3]).reshape(-1, 3).mean(0)]
    Image.fromarray((a * 255 + 0.5).astype('u1')).save(f'{SAL}/{nombre}.webp', quality=q, method=6)
def normal(h, fuerza):
    """h: alturas periódicas. Verde hacia arriba (OpenGL) con la fila 0 en v = 0."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * fuerza; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * fuerza
    n = np.dstack([-dx, -dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * 0.5 + 0.5
def nube(n, octavas, semilla, m=None):
    """Ruido suave periódico, media 0."""
    r = np.random.default_rng(semilla); m = m or n; s = np.zeros((m, n), 'f4')
    for k, a in octavas:
        g = r.normal(size=(max(1, k * m // n), k)).astype('f4'); g = np.pad(g, 3, mode='wrap')
        e = cv2.resize(g, None, fx=n / k, fy=n / k, interpolation=cv2.INTER_CUBIC); o = int(3 * n / k); s += a * e[o:o + m, o:o + n]
    return s

# --- suelo de lamas: 16 × 2 lamas de 19 × 128 cm. Roble pardo: veta fina que ondula y se junta a ratos, lamas parecidas y juntas que casi no se ven
def suelo():
    N = 2048; an, la = N // 16, N // 2
    v = leer('white_oak_veneer'); k = v.shape[0]; n = cv2.GaussianBlur(np.tile(reducir(v, 256), (3, 3, 1)), (0, 0), 256 / 7)[256:512, 256:512]; v = v / cv2.resize(n, (k, k), interpolation=cv2.INTER_CUBIC) ** 0.75  # fuera las nubes: se repetirían
    v = reducir(v, int(0.5 * N / 3.04), int(1.0 * N / 2.56)); v = v / v.mean((0, 1)); v = np.tile(1 + (v - 1) * 0.72, (3, 2, 1)); H, A = v.shape[0] // 3, v.shape[1] // 2
    a = np.zeros((N, N, 3), 'f4'); h = np.zeros((N, N), 'f4')
    for i in range(16):
        des = int(rng.integers(0, la))
        for j in range(2):
            x, y = rng.integers(0, A), rng.integers(0, H)
            q = lambda ny, nx, k: cv2.resize(rng.normal(size=(ny, nx)).astype('f4'), (an, la), interpolation=cv2.INTER_CUBIC) * k
            X, Y = np.meshgrid(np.arange(an, dtype='f4'), np.arange(la, dtype='f4'))  # la veta no va recta: se desvía unos milímetros a lo largo de la lama
            t = cv2.remap(v, x + X + q(5, 2, 4) + q(12, 4, 1.1), y + Y + q(4, 3, 14), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
            g = t.mean(2, keepdims=True); t = 1 + (g + (t - g) * 0.3 - 1) * np.clip(1.0 + q(5, 6, 0.32), 0.4, 1.8)[..., None]  # tramos lisos y tramos marcados
            if rng.random() < 0.5: t = t[::-1]
            if rng.random() < 0.5: t = t[:, ::-1]
            bajo = cv2.resize(rng.normal(size=(4, 11)).astype('f4'), (an, la), interpolation=cv2.INTER_CUBIC)  # vetas largas propias de cada lama
            tono = 1 + rng.normal(0, 0.018); calor = rng.normal(0, 0.004)
            t = t * tono * (1 + 0.024 * bajo[..., None]) * np.array([1 + calor, 1, 1 - calor])
            m = np.ones((la, an), 'f4'); m[:, 0] = 0.84; m[:, -1] = 0.93; m[0] = 0.84; m[-1] = 0.93
            z = np.ones((la, an), 'f4'); z[:, 0] = z[:, -1] = 0; z[0] = z[-1] = 0
            fil = (np.arange(la) + des + j * la) % N
            a[fil, i * an:(i + 1) * an] = t * m[..., None]; h[fil, i * an:(i + 1) * an] = z
    a = (a * np.array([0.66, 0.64, 0.61])).astype('f4')
    guardar('roble', a, 80)
    gr = cv2.GaussianBlur(cv2.cvtColor(a, cv2.COLOR_RGB2GRAY), (0, 0), 1.2)
    guardar('roble_n', normal(reducir(h * 0.35 + gr * 0.5, 1024), 0.55), 80, False)

def losas(nombre, piezas, junta, tono, variacion, n, seco=0.5, sem=1, jc=0.82, sup=0.03):
    """piezas: (columnas, filas) por textura."""
    nx, ny = piezas; W, H = n
    a = nube(W, [(3, sup * 0.7), (9, sup * 0.5), (31, sup * 0.35), (120, sup * 0.3), (400, sup * 0.35)], sem, H)
    t = np.ones((H, W, 3), 'f4') * (1 + a[..., None]); h = np.ones((H, W), 'f4')
    r = np.random.default_rng(sem + 5)
    for j in range(ny):
        for i in range(nx):
            x0, x1, y0, y1 = W * i // nx, W * (i + 1) // nx, H * j // ny, H * (j + 1) // ny
            t[y0:y1, x0:x1] *= (1 + r.normal(0, variacion)) * np.array([1 + r.normal(0, 0.0015), 1, 1])
    for i in range(nx):
        x = W * i // nx; t[:, x:x + junta] = jc; h[:, x:x + junta] = 0
    for j in range(ny):
        y = H * j // ny; t[y:y + junta] = jc; h[y:y + junta] = 0
    guardar(nombre, t * np.array(tono), 82)
    guardar(nombre + '_n', normal(cv2.GaussianBlur(h, (0, 0), 0.8), seco), 82, False)

def tela(nombre, origen, canal_n, n=512, contraste=1.0, trozo=1.0):
    v = leer(origen); s = int(v.shape[0] * trozo); g = cv2.cvtColor(v[:s, :s], cv2.COLOR_RGB2GRAY)
    g = g / cv2.GaussianBlur(g, (0, 0), s / 12); g = reducir(g, n); g = 0.8 * (1 + (g / g.mean() - 1) * contraste)
    guardar(nombre, np.dstack([g] * 3), 76)
    m = reducir(leer(origen, 'nor_gl')[:s, :s], n); m[..., 1] = 1 - m[..., 1]; guardar(nombre + '_n', m, 78, False)

def cielo():
    a = cv2.cvtColor(cv2.imread(os.environ['CIELO'], -1), cv2.COLOR_BGR2RGB); H, W = a.shape[:2]
    a = a[: int(H * 0.52)]; med = np.median(a.sum(2)) / 3; a = a / med
    y = a.mean(2, keepdims=True); a = a * 0.86 + y * 0.14   # algo menos azul
    k = np.clip((np.arange(a.shape[0]) / H - 0.36) / 0.14, 0, 1)[:, None, None]; bruma = np.array([1.55, 1.75, 1.95]); a = a * (1 - 0.75 * k ** 1.6) + bruma * 0.75 * k ** 1.6
    a = a / (1 + a / 6)                                     # hombro suave cerca del sol
    guardar('cielo', srgb(np.clip(a / 4.2, 0, 1)), 84, False); medias['cielo'] = 4.2

if toca('suelo'): suelo()
if toca('losas'):
    losas('azulejo', (2, 4), 3, (0.70, 0.665, 0.615), 0.012, (1024, 1024), 0.8, 11, 0.93, 0.035)
    losas('gres', (2, 2), 3, (0.66, 0.635, 0.595), 0.012, (1024, 1024), 0.6, 21, 0.78, 0.05)
    losas('gresExterior', (3, 3), 5, (0.78, 0.69, 0.61), 0.02, (1024, 1024), 0.9, 31, 0.72, 0.06)
if toca('telas'):
    tela('lino', 'rough_linen', True, 512, 1.0, 0.5); tela('punto', 'waffle_pique_cotton', True, 512, 0.9, 0.5); tela('lana', 'wool_boucle', True, 512, 0.0, 0.5)
    v = leer('oak_veneer_01'); v = reducir(v, 1024); v = v.mean((0, 1)) * (1 + (v / v.mean((0, 1)) - 1) * 0.55); guardar('madera', v * np.array([1.12, 1.14, 1.2]), 78)
if toca('exterior'):
    g = reducir(leer('leafy_grass'), 1024); l = cv2.cvtColor(g, cv2.COLOR_RGB2GRAY)[..., None]; g = g * 0.3 + l * np.array([0.98, 1.06, 0.66]) * 0.7; guardar('cesped', g, 70)
    s = reducir(leer('concrete_pavers'), 512); guardar('senda', s * 0.6 + 0.3, 72)
if toca('cielo'): cielo()
json.dump(medias, open(f'{SAL}/texturas.json', 'w'), indent=0)
