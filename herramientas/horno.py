"""Hornea la luz con Cycles. Uso:
  CIELO=<cielo .hdr> scripts/turno.sh python -I herramientas/horno.py <carpeta de trabajo> [muestras] [pasada…]
Guarda por separado cielo, sol y focos (en .npy, lineal) para mezclarlos luego sin volver a hornear."""
import bpy, sys, os, json, math, time, numpy as np, addon_utils
import cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cartas import rects, alisar_franjas

DIR = sys.argv[1]; MUESTRAS = int(sys.argv[2]) if len(sys.argv) > 2 else 256; SOLO = set(sys.argv[3:])
info = json.load(open(f'{DIR}/info.json')); leer = lambda n, t='<f4': np.fromfile(f'{DIR}/{n}.bin', t)
bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable('cycles')
sc = bpy.context.scene; sc.render.engine = 'CYCLES'
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = os.environ.get('GPU', 'METAL'); pr.get_devices()
for d in pr.devices: d.use = d.type != 'CPU'
c = sc.cycles; c.device = 'GPU'; c.max_bounces = 10; c.diffuse_bounces = 10; c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 12; c.use_adaptive_sampling = False; c.blur_glossy = 1

def malla(nombre, pos, idx):
    m = bpy.data.meshes.new(nombre); n = len(idx) // 3; m.vertices.add(len(pos) // 3); m.vertices.foreach_set('co', pos)
    m.loops.add(len(idx)); m.loops.foreach_set('vertex_index', idx.astype('i4')); m.polygons.add(n); m.polygons.foreach_set('loop_start', np.arange(n, dtype='i4') * 3)
    m.update(calc_edges=True); o = bpy.data.objects.new(nombre, m); sc.collection.objects.link(o); return o

# --- lo que tapa y rebota
mat = bpy.data.materials.new('difuso'); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear()
dif = nt.nodes.new('ShaderNodeBsdfDiffuse'); sal = nt.nodes.new('ShaderNodeOutputMaterial'); at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'tono'
nt.links.new(at.outputs['Color'], dif.inputs['Color']); nt.links.new(dif.outputs[0], sal.inputs[0])
tapan = {}
for k in ('fijo', 'mueble'):
    o = malla(k, leer(k + '-pos'), leer(k + '-idx', '<u4')); col = leer(k + '-col').reshape(-1, 3)
    a = o.data.color_attributes.new('tono', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.hstack([col, np.ones((len(col), 1), 'f4')]).ravel()); o.data.materials.append(mat); tapan[k] = o

# --- lo que recibe
def receptor(nombre, V, uv, lado):
    """V: (n, 4, 3) cuadriláteros; en ejes de Blender y con la cara hacia su normal."""
    n = len(V); o = malla(nombre, V.reshape(-1).astype('f4'), (np.arange(n)[:, None] * 4 + np.array([0, 1, 2, 0, 2, 3])).ravel())
    u = o.data.uv_layers.new(name='luz'); idx = (np.arange(n)[:, None] * 4 + np.array([0, 1, 2, 0, 2, 3])).ravel(); u.data.foreach_set('uv', uv.reshape(-1, 2)[idx].ravel().astype('f4'))
    im = bpy.data.images.new(nombre, lado, lado, alpha=False, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    m = bpy.data.materials.new(nombre); m.use_nodes = True; t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.nodes.active = t
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.8, .8, .8, 1); b.inputs['Specular IOR Level'].default_value = 0
    o.data.materials.append(m)
    for f in ('diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'): setattr(o, 'visible_' + f, False)
    o.hide_render = True; return o, im  # visible_camera se queda: sin ella Cycles no hornea nada
aB = lambda P: P * np.array([1, -1, 1])
recep = {}
for k, a in info['atlas'].items():
    V = aB(leer(k + '-cartas-pos').reshape(-1, 4, 3)); N = aB(leer(k + '-cartas-nor').reshape(-1, 3)); uv = leer(k + '-cartas-uv').reshape(-1, 4, 2)
    g = np.cross(V[:, 1] - V[:, 0], V[:, 3] - V[:, 0]); mal = (g * N).sum(1) < 0; V[mal] = V[mal][:, ::-1]; uv[mal] = uv[mal][:, ::-1]
    S = leer(k + '-sueltos').reshape(-1, 6); P, Q = aB(S[:, :3]), aB(S[:, 3:]); n = len(P); lado = int(math.ceil(math.sqrt(n)))
    t = np.cross(Q, np.where(np.abs(Q[:, 2:]) > 0.9, [1.0, 0, 0], [0, 0, 1.0])); t /= np.linalg.norm(t, axis=1, keepdims=True); b = np.cross(Q, t); r = 0.0015
    W = np.stack([P - t * r - b * r, P + t * r - b * r, P + t * r + b * r, P - t * r + b * r], 1)
    i, j = np.arange(n) % lado, np.arange(n) // lado; U = np.stack([np.stack([i, j], 1), np.stack([i + 1, j], 1), np.stack([i + 1, j + 1], 1), np.stack([i, j + 1], 1)], 1) / lado
    recep[k] = (receptor(k + '-cartas', V, uv, a['lado']), receptor(k + '-sueltos', W, U, lado))

# --- luces. Unidades: el cielo medio da irradiancia π (una cara blanca al raso, sin sol, devuelve 1)
mundo = bpy.data.worlds.new('m'); sc.world = mundo; mundo.use_nodes = True; wn = mundo.node_tree; fondo = wn.nodes['Background']
h = cv2.cvtColor(cv2.imread(os.environ['CIELO'], -1), cv2.COLOR_BGR2RGB); h = cv2.resize(h, (1024, 512), interpolation=cv2.INTER_AREA); H, A = h.shape[:2]
lum = h.mean(2); solc = np.unravel_index(lum.argmax(), lum.shape)[1] / A; med = np.median(lum[:H // 2]); h = np.minimum(h, med * 7)
giro = info['sol']['azimutPlano'] / 360 + 0.75 - solc; h = np.roll(h, int(round(giro * A)), 1)
el = (0.5 - (np.arange(H) + 0.5) / H) * math.pi; peso = np.clip(np.sin(el), 0, None) * np.cos(el); h /= (h.mean(2) * peso[:, None]).sum() / (peso.sum() * A); h[H // 2:] = 0.45
imc = bpy.data.images.new('cielo', A, H, float_buffer=True); imc.colorspace_settings.name = 'Non-Color'; imc.pixels.foreach_set(np.dstack([h[::-1], np.ones((H, A))]).astype('f4').ravel())
te = wn.nodes.new('ShaderNodeTexEnvironment'); te.image = imc; wn.links.new(te.outputs[0], fondo.inputs[0])
az, alt = math.radians(info['sol']['azimutPlano']), math.radians(info['sol']['altura'])
from mathutils import Vector
sol = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); sol.data.energy = 1.0; sol.data.angle = math.radians(1.2); sc.collection.objects.link(sol)
sol.rotation_euler = Vector((math.sin(az) * math.cos(alt), math.cos(az) * math.cos(alt), math.sin(alt))).to_track_quat('Z', 'Y').to_euler()
focos = []
for f in info['focos']:
    l = bpy.data.lights.new('foco', 'AREA'); o = bpy.data.objects.new('foco', l); sc.collection.objects.link(o); focos.append(o); l.use_shadow = True
    if f['tipo'] == 'espejo':
        x0, y0, x1, y1 = f['caja']; d = {'norte': (0, 1), 'sur': (0, -1), 'este': (1, 0), 'oeste': (-1, 0)}[f['frente']]
        ce = Vector(((x0 + x1) / 2 + d[0] * ((x1 - x0) / 2 + 0.01), -(y0 + y1) / 2 + d[1] * ((y1 - y0) / 2 + 0.01), sum(f['z']) / 2))
        l.shape = 'RECTANGLE'; l.size = max(x1 - x0, y1 - y0); l.size_y = f['z'][1] - f['z'][0]; o.location = ce; o.rotation_euler = Vector((-d[0], -d[1], 0)).to_track_quat('Z', 'Y').to_euler(); l.energy = 3.0
    elif f['tipo'] == 'tira':  # bajo los muebles altos, mirando hacia abajo; la fuerza, a ojo: el lado largo manda
        x0, y0, x1, y1 = f['caja']; l.shape = 'RECTANGLE'; l.size = x1 - x0; l.size_y = y1 - y0; o.location = ((x0 + x1) / 2, -(y0 + y1) / 2, f['z'][0] - 0.003); l.energy = 5.0
    else:
        l.shape = 'DISK'; l.size = f['r'] * 1.6; o.location = (f['p'][0], -f['p'][1], f['p'][2] - (0.052 if f['tipo'] == 'plafon' else 0.008)); l.energy = 9.0 if f['tipo'] == 'foco' else 11.0

def ruido_fuera(a):
    """Limpieza con el filtro de Blender (OIDN), sobre la raíz para no manchar lo oscuro."""
    H, W = a.shape[:2]; im = bpy.data.images.new('e', W, H, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.dstack([a, np.ones((H, W))]).astype('f4').ravel())
    s = bpy.data.scenes.new('limpia'); s.use_nodes = True; n = s.node_tree; n.nodes.clear(); s.render.resolution_x, s.render.resolution_y = W, H; s.render.resolution_percentage = 100; s.view_settings.view_transform = 'Raw'
    i = n.nodes.new('CompositorNodeImage'); i.image = im; d = n.nodes.new('CompositorNodeDenoise'); d.use_hdr = True; d.prefilter = 'NONE'; o = n.nodes.new('CompositorNodeComposite'); n.links.new(i.outputs[0], d.inputs[0]); n.links.new(d.outputs[0], o.inputs[0])
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '32'; s.render.filepath = f'{DIR}/limpia.exr'
    bpy.ops.render.render(write_still=True, scene=s.name); bpy.data.scenes.remove(s); bpy.data.images.remove(im)
    r = bpy.data.images.load(f'{DIR}/limpia.exr'); r.colorspace_settings.name = 'Non-Color'; x = np.empty(W * H * 4, 'f4'); r.pixels.foreach_get(x); bpy.data.images.remove(r); return x.reshape(H, W, 4)[..., :3].copy()

def hornear(k, cual, estado, pasada):
    o, im = recep[k][cual]; nombre = f"{estado}-{k}-{'sueltos' if cual else 'cartas'}-{pasada}"
    if SOLO and not any(s in nombre for s in SOLO): return
    if os.environ.get('SOLO_LIMPIAR'):  # repite el filtro de ruido sobre lo ya horneado
        if not cual: x = np.load(f'{DIR}/{nombre}-crudo.npy').astype('f4'); np.save(f'{DIR}/{nombre}.npy', alisar_franjas(x, ruido_fuera(x), rects(f'{DIR}/{k}-sitio.bin')).astype('f2'))
        return
    t = time.time(); tapan['mueble'].hide_render = estado == 'vacio'
    fondo.inputs[1].default_value = 1.0 if pasada == 'cielo' else 0.0; sol.hide_render = pasada != 'sol'
    for f in focos: f.hide_render = pasada != 'focos'
    for x in recep.values():
        for q, _ in x: q.hide_render = q != o
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    c.samples = MUESTRAS * (6 if cual else 1); directo = pasada != 'sol' or k == 'ext'
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'INDIRECT', 'DIRECT'} if directo else {'INDIRECT'}, margin=0 if cual else 3, margin_type='EXTEND', use_clear=True)
    x = np.empty(im.size[0] * im.size[1] * 4, 'f4'); im.pixels.foreach_get(x); x = x.reshape(im.size[1], im.size[0], 4)[..., :3]
    if not cual:
        np.save(f'{DIR}/{nombre}-crudo.npy', x.astype('f2')); x = alisar_franjas(x, ruido_fuera(x), rects(f'{DIR}/{k}-sitio.bin'))
    np.save(f'{DIR}/{nombre}.npy', x.astype('f2')); print(nombre, f'{time.time() - t:.0f} s', 'media', x.mean((0, 1)).round(4), flush=True)

for estado, ks in (('vacio', ('fijo', 'ext')), ('amueblado', ('fijo', 'mueble'))):
    for k in ks:
        for p in ('cielo', 'sol') if k == 'ext' else ('cielo', 'sol', 'focos'):
            for cual in (0, 1): hornear(k, cual, estado, p)
