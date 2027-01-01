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
        if min(w, h) > 12 and b.any(): b = cv2.erode(b.astype('u1'), np.ones((3, 3), 'u1'), borderType=cv2.BORDER_CONSTANT, borderValue=1).astype(bool)  # el vecino de uno enterrado está medio tapado: deja puntos oscuros
        ok[y0:y0 + h, x0:x0 + w] = b
    return ok

def sin_trazos(m, crudo, ok, sitio, parte=0.35):
    """El filtro de ruido mancha de luz lo enterrado y ya no se distingue de lo que ve poca: junto a lo que en crudo da cero sobra lo mucho más oscuro que
    su alrededor (trazos al pie de los muebles). Lo demás se queda: es la sombra de contacto."""
    ok = ok.copy(); y, c = m.mean(2), crudo.mean(2)
    for x, y0, w, h in sitio:
        z = (slice(y0, y0 + h), slice(x, x + w)); nulo = c[z] <= 1e-5
        if min(w, h) <= 12 or not nulo.any(): continue
        cerca = cv2.dilate(nulo.astype('u1'), np.ones((5, 5), 'u1')).astype(bool)
        p = (ok[z] & ~cerca).astype('f4'); n = cv2.blur(p, (7, 7), borderType=cv2.BORDER_CONSTANT)  # solo con los de al lado: al otro lado del marco de una ventana ya es la calle
        ok[z] &= ~(cerca & (n > 1e-3) & (y[z] * n < parte * cv2.blur(y[z] * p, (7, 7), borderType=cv2.BORDER_CONSTANT)))
    return ok

def completar(m, sitio, ok):
    """Quita los texeles enterrados y rodea cada carta con su propio borde; el fondo queda parecido a lo de alrededor."""
    r = m.copy(); hecho = np.zeros(ok.shape, bool); H, W = ok.shape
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

def pulir(m, sitio, paso, umbral=0.05):
    """Quita las manchas suaves que deja el horno: alisa cada carta en escala logarítmica, solo donde el brillo casi no cambia o lo que cambia es grano, para no borrar sombras."""
    if not paso: return m
    r = np.log2(np.maximum(m, 1e-6)).astype('f4')
    for x, y, w, h in sitio:
        if min(w, h) < 12:  # un canto (el escalón de un techo): se alisa solo a lo largo, y solo donde no hay sombra
            if max(w, h) < 60: continue
            q = r[y:y + h, x:x + w]; b = cv2.GaussianBlur(q, (0, 0), sigmaX=14 if w > h else 0.01, sigmaY=0.01 if w > h else 14, borderType=cv2.BORDER_REPLICATE).reshape(q.shape)
            d = cv2.GaussianBlur(np.abs(b - q).max(2), (0, 0), 3)[..., None]; q = q + (b - q) * np.exp(-(d / 0.25) ** 2)
            a, b, c, d = min(2, y), min(2, m.shape[0] - y - h), min(2, x), min(2, m.shape[1] - x - w); r[y - a:y + h + b, x - c:x + w + d] = np.pad(q, ((a, b), (c, d), (0, 0)), 'edge'); continue
        q = r[y:y + h, x:x + w].copy(); tope = umbral if min(w, h) > 30 else umbral * 4  # en una franja estrecha (sobre una puerta) el filtro de ruido deja nubes más marcadas
        for s in (paso, paso * 2, paso * 4):
            n = min(int(3 * s), min(w, h) - 1); b = cv2.GaussianBlur(np.pad(q, ((n, n), (n, n), (0, 0)), 'reflect', reflect_type='odd'), (0, 0), s)[n:-n, n:-n];  # bordes que siguen la pendiente: así dos cartas de la misma pared casan
            d = np.abs(b - q).max(2, keepdims=True); d = cv2.GaussianBlur(d, (0, 0), s)
            f = b.mean(2); e = np.hypot(*np.gradient(f)) * s; e = cv2.dilate(e, np.ones((2 * int(s) + 1,) * 2, 'u1'), borderType=cv2.BORDER_REPLICATE)  # una sombra sigue ahí tras alisar; el grano, no
            q += (b - q) * np.exp(-(np.minimum(d, e) / tope) ** 2)[..., None]
        a, b, c, d = min(2, y), min(2, m.shape[0] - y - h), min(2, x), min(2, m.shape[1] - x - w); r[y - a:y + h + b, x - c:x + w + d] = np.pad(q, ((a, b), (c, d), (0, 0)), 'edge')
    return np.exp2(r)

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

def suavizar_vertices(l, pos, nor, pieza, s=0.012):
    """Quita el grano de la luz por vértice: media con los vecinos de la misma pieza que miran al mismo lado (s, en metros)."""
    r = l.copy(); y = np.log2(np.maximum(l, 1e-6)); orden = np.argsort(pieza, kind='stable'); cortes = np.flatnonzero(np.diff(pieza[orden])) + 1
    for g in np.split(orden, cortes):
        g = g[np.argsort(pos[g, 0], kind='stable')]; x = pos[g, 0]
        for t in range(0, len(g), 256): # por tramos a lo largo de x: solo se comparan vértices cercanos
            q = g[t:t + 256]; c = g[np.searchsorted(x, x[t] - 3 * s):np.searchsorted(x, pos[q[-1], 0] + 3 * s, 'right')]
            w = np.exp(-((pos[q][:, None] - pos[c][None]) ** 2).sum(2) / (2 * s * s)) * (nor[q] @ nor[c].T > 0.9); r[q] = np.exp2(w @ y[c] / w.sum(1, keepdims=True))
    return r
