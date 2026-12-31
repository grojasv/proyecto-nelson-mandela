"""Planta de interior ligera y láminas de árboles y matas. Uso:
  RECURSOS=<carpeta polyhaven> scripts/turno.sh python -I herramientas/plantas.py [public/escena]"""
import bpy, os, sys, math, json, numpy as np, addon_utils, tempfile
from mathutils import Vector, Matrix
from PIL import Image

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAL = sys.argv[1] if len(sys.argv) > 1 else os.path.join(RAIZ, 'public', 'escena')
REC = os.environ['RECURSOS']; TMP = tempfile.mkdtemp()

def vacia():
    bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable('io_scene_gltf2')
def importar(n):
    bpy.ops.import_scene.gltf(filepath=f'{REC}/m/{n}/{n}.gltf'); return [o for o in bpy.context.scene.objects if o.type == 'MESH']

def planta():
    vacia(); obs = importar('pachira_aquatica_01'); partes = {'tronco': [], 'hojas': []}
    for o in [q for q in obs if q.name.endswith('_d')]:  # el ejemplar más alto de los cuatro
        o.location.x = 0
        k = 'hojas' if 'leaves' in o.data.materials[0].name else 'tronco'
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = 0.42 if k == 'hojas' else 0.5
        partes[k].append(o)
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); bloques, cab = [], []; alto = 0
    for k in ('tronco', 'hojas'):
        P, N, U, I, vis = [], [], [], [], {}
        for o in partes[k]:
            e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); uv = me.uv_layers.active.data; M = o.matrix_world; R = M.to_3x3().inverted().transposed()
            for t in me.loop_triangles:
                for li, vi in zip(t.loops, t.vertices):
                    u = uv[li].uv; n = (R @ Vector(me.corner_normals[li].vector)).normalized(); c = (o.name, vi, round(u[0], 3), round(u[1], 3))
                    if c not in vis:
                        p = M @ me.vertices[vi].co; vis[c] = len(P); P.append((p.x, p.y, p.z)); N.append(tuple(n)); U.append((u[0], 1 - u[1]))
                    I.append(vis[c])
            e.to_mesh_clear()
        P = np.array(P); alto = max(alto, P[:, 2].max()); print(k, len(P), 'vértices', len(I) // 3, 'triángulos')
        cab += [len(P), len(I)]
        bloques += [np.round(P * 8192).astype('<i2').tobytes(), np.round(np.array(N) * 127).astype('i1').tobytes(), np.round(np.clip(U, 0, 1) * np.array(65535)).astype('<u2').tobytes(), np.array(I, '<u2').tobytes()]
    with open(f'{SAL}/planta.bin', 'wb') as f:
        f.write(np.array(cab + [round(alto * 1000)], '<u4').tobytes())
        for b in bloques: f.write(b + b'\0' * (-len(b) % 4))
    d = f'{REC}/m/pachira_aquatica_01/textures/pachira_aquatica_01_'
    Image.open(d + 'leaves_diff_1k.jpg').resize((512, 512), Image.LANCZOS).save(f'{SAL}/hoja.webp', quality=78, method=6)
    Image.open(d + 'bark_diff_1k.jpg').resize((256, 256), Image.LANCZOS).save(f'{SAL}/tronco.webp', quality=75, method=6)

def lamina(nombre, modelo, quedar, copias, px=512):
    """copias: [(x, y, z, giro, escala)] del mismo modelo, para que la copa quede tupida."""
    vacia(); obs = importar(modelo); sc = bpy.context.scene
    if quedar is not None:  # el modelo trae varios ejemplares: el n.º `quedar` por altura
        obs.sort(key=lambda o: -o.dimensions.z); sobra = [o for i, o in enumerate(obs) if i != quedar]; obs = [obs[quedar]]
        for o in sobra: bpy.data.objects.remove(o)
    bpy.context.view_layer.update()
    base = [(o, o.matrix_world.copy()) for o in obs]; c0 = sum((np.array(o.matrix_world @ Vector(c)) for o in obs for c in o.bound_box), np.zeros(3)) / (8 * len(obs))
    todos = []
    for x, y, z, g, e in copias:
        M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(g, 4, 'Z') @ Matrix.Scale(e, 4) @ Matrix.Translation((-c0[0], -c0[1], 0))
        for o, w in base: q = o.copy(); sc.collection.objects.link(q); q.matrix_world = M @ w; todos.append(q)
    for o, _ in base: bpy.data.objects.remove(o)
    obs = todos; bpy.context.view_layer.update()
    P = np.array([o.matrix_world @ Vector(c) for o in obs for c in o.bound_box]); lo, hi = P.min(0), P.max(0)
    lado = max(hi[2], hi[0] - lo[0]) * 1.02; cx = (lo[0] + hi[0]) / 2
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = lado; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    co.location = (cx, -30, lado / 2); co.rotation_euler = (math.pi / 2, 0, 0)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.85, 0.93, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    l = bpy.data.lights.new('s', 'SUN'); l.energy = 3.2; l.color = (1, 0.93, 0.8); l.angle = 0.1; lo_ = bpy.data.objects.new('s', l); lo_.rotation_euler = (math.radians(48), 0, math.radians(38)); sc.collection.objects.link(lo_)
    r = sc.render; r.engine = 'CYCLES'; r.film_transparent = True; r.resolution_x = r.resolution_y = px; sc.cycles.samples = 64; sc.cycles.use_denoising = False; sc.view_settings.view_transform = 'Standard'
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices(); [setattr(d, 'use', True) for d in p.devices]; sc.cycles.device = 'GPU'
    r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = f'{TMP}/{nombre}.png'; bpy.ops.render.render(write_still=True)
    im = np.asarray(Image.open(r.filepath)).astype('f4'); print(nombre, 'cobertura', (im[..., 3] > 127).mean())
    return im

def sangrar(im):
    """Extiende el color bajo lo transparente para que no salgan halos."""
    import cv2
    a = im[..., 3:] / 255; s, k = im[..., :3] * a, a.copy(); c = s.copy(); p = k.copy()
    for r in (2, 6, 18, 60):
        c += cv2.GaussianBlur(s, (0, 0), r) * 0.02; p += cv2.GaussianBlur(k, (0, 0), r)[..., None] * 0.02
    return np.dstack([np.clip(c / np.maximum(p, 1e-6), 0, 255), im[..., 3:]])

if os.environ.get('SOLO') != 'laminas': planta()
if os.environ.get('SOLO') != 'planta':
    az = np.random.default_rng(3); T = 2 * math.pi
    monton = lambda n, rx, ry, h, e0, e1: [(*(np.array([rx, ry]) * math.sqrt(az.random()) * np.array([math.cos(t), math.sin(t)])), h * az.random() - 0.02, az.random() * T, e0 + az.random() * (e1 - e0)) for t in az.random(n) * T]
    L = [lamina('arbol1', 'tree_small_02', None, [(0.1 * math.cos(k), 0.1 * math.sin(k), 0, k * 1.35, 1 - 0.05 * k) for k in range(5)]),
         lamina('arbol2', 'tree_small_02', None, [(0.45 * math.cos(k * 1.1), 0.45 * math.sin(k * 1.1), -1.5 + 0.12 * k, 2 + k * 1.1, 0.92 + 0.03 * k) for k in range(6)]),
         lamina('mata1', 'shrub_04', None, monton(70, 0.32, 0.3, 0.22, 0.7, 1.2)),
         lamina('mata2', 'searsia_lucida', 4, monton(16, 0.5, 0.4, -0.25, 0.7, 1.05))]
    L = [sangrar(x) for x in L]; hoja = np.vstack([np.hstack(L[:2]), np.hstack(L[2:])])
    Image.fromarray(np.clip(hoja, 0, 255).astype('u1'), 'RGBA').save(f'{SAL}/laminas.webp', quality=80, alpha_quality=85, method=6, exact=True)
