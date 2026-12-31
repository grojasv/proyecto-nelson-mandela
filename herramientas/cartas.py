"""Arreglos de los mapas de luz que conocen el sitio de cada carta (cara): así ninguna mancha a su vecina."""
import numpy as np, cv2

def rects(ruta): return [(int(x), int(y), int(w), int(h) & 32767) for x, y, w, h in np.fromfile(ruta, '<u2').reshape(-1, 4)]

def _rellenar(a, ok):
    """Rellena lo que no vale con lo válido más cercano, suavizado por escalas."""
    if ok.all() or not ok.any(): return a
    r, falta, k = a.copy(), ~ok, 1.0
    w = ok.astype('f4'); v = a * w[..., None]
    while falta.any() and k < 4096:
        n = cv2.GaussianBlur(w, (0, 0), k, borderType=cv2.BORDER_REPLICATE); s = cv2.GaussianBlur(v, (0, 0), k, borderType=cv2.BORDER_REPLICATE).reshape(a.shape)
        ya = falta & (n > 1e-3); r[ya] = s[ya] / n[ya][:, None]; falta &= ~ya; k *= 2
        if k > max(w.shape) * 2: break
    r[falta] = np.median(a[ok], axis=0); return r

def validos(m, sitio):
    """Texeles que ven algo de luz; los enterrados en otra pieza dan cero."""
    y = m.mean(2); ok = np.zeros(y.shape, bool)
    for x0, y0, w, h in sitio:
        q = y[y0:y0 + h, x0:x0 + w]; b = q > 2e-4
        if b.any(): b &= q > 0.02 * np.median(q[b])
        ok[y0:y0 + h, x0:x0 + w] = b
    return ok

def completar(m, sitio, ok=None):
    """Quita los texeles enterrados y rodea cada carta con su propio borde; el fondo queda parecido a lo de alrededor."""
    ok = validos(m, sitio) if ok is None else ok; r = m.copy(); hecho = np.zeros(ok.shape, bool); H, W = ok.shape
    for x, y, w, h in sitio:
        q = _rellenar(m[y:y + h, x:x + w], ok[y:y + h, x:x + w]); r[y:y + h, x:x + w] = q
        a, b, c, d = min(2, y), min(2, H - y - h), min(2, x), min(2, W - x - w)
        r[y - a:y + h + b, x - c:x + w + d] = np.pad(q, ((a, b), (c, d), (0, 0)), 'edge'); hecho[y - a:y + h + b, x - c:x + w + d] = True
    return _rellenar(r, hecho)

def alisar_franjas(crudo, limpio, sitio, fina=6, media=28):
    """En caras estrechas el filtro de ruido mezcla vecinas: las finas se alisan solo a lo largo, desde lo crudo; las medianas, un poco más."""
    r = limpio.copy()
    for x, y, w, h in sitio:
        m = min(w, h)
        if m > media: continue
        q = (crudo if m <= fina else limpio)[y:y + h, x:x + w]; largo, corto = (5, 0.01) if m <= fina else (4, 1.2); sx, sy = (largo, corto) if w >= h else (corto, largo)
        r[y:y + h, x:x + w] = cv2.GaussianBlur(q, (0, 0), sigmaX=sx, sigmaY=sy, borderType=cv2.BORDER_REPLICATE).reshape(q.shape)
    return r

def completar_vertices(l, pos, pieza):
    """Un vértice enterrado en otra pieza no ve luz: toma la del vértice iluminado más cercano de su pieza."""
    y = l.mean(1); r = l.copy(); orden = np.argsort(pieza, kind='stable'); cortes = np.flatnonzero(np.diff(pieza[orden])) + 1
    for g in np.split(orden, cortes):
        b = y[g] > 2e-4
        if b.any(): b &= y[g] > 0.03 * np.median(y[g][b])
        si, no = g[b], g[~b]
        for t in range(0, len(no) if len(si) else 0, 512):
            q = no[t:t + 512]; d = ((pos[q][:, None] - pos[si][None]) ** 2).sum(2); r[q] = l[si[d.argmin(1)]]
    return r
