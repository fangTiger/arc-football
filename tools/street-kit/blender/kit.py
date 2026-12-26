# 街景零件库：楼面开间、店铺、招牌、路灯和行道树。店铺室内烘焙光照贴图，其余零件由网页端着色。
# 用法：Blender -b --factory-startup -P kit.py -- 字体目录 输出目录 [采样数]
# 局部坐标：沿墙为 x，朝外为 -y（导出后是 +z），向上为 z；开间居中、底部在 0
import bpy, sys, os, math, random
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo import Group
FONTS, OUT, *REST = sys.argv[sys.argv.index('--') + 1:]
SAMPLES = int(REST[0]) if REST else 96
os.makedirs(OUT, exist_ok=True); bpy.ops.wm.read_factory_settings(use_empty=True); random.seed(5)
srgb = lambda h: tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))
M = {}
def mat(name, color, emit=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(color), 1); b.inputs['Roughness'].default_value = .85
    if emit: b.inputs['Emission Color'].default_value = (*srgb(color), 1); b.inputs['Emission Strength'].default_value = emit
    M[name] = m
# 颜色只用于烘焙时的反光；网页端按同名材质重新着色
for n, c in dict(wall='#8a8278', trim='#8e887e', stone='#5b5853', metal='#3a3d42', frame='#26282b', panel='#15161a', shutter='#6d7074', glass='#0a0c10', shopglass='#0a0c10', awning_r='#a3262b', awning_g='#1f5c46', awning_w='#d9d2c3',
    shop_wall='#cfc8bc', shop_plaster='#b3a996', shop_floor='#77706a', shop_wood='#7d5a3c', shop_top='#3b332c', bark='#4a3d30', leaf='#3f5a2c', lampmetal='#24272a').items(): mat(n, c)
for n, (c, e) in dict(shop_glow=('#ffcf9e', 16), shop_led=('#fff0dc', .6), shop_globe=('#ffd9ae', 9), lamp=('#ffd3a0', 20), neon_pink=('#ff2f7d', 1), neon_cyan=('#25d8ff', 1), neon_gold=('#ffae3a', 1), neon_red=('#ff2b22', 1), neon_green=('#35ff9a', 1), neon_white=('#ffeeda', 1), neon_violet=('#8f4dff', 1)).items(): mat(n, c, e)

def box(g, m, u0, u1, d0, d1, z0, z1, skip='', ref=None):
    """d 为朝外的距离；默认不生成贴墙的背面。skip 用 o 外 b 背 l 左 r 右 T 顶 B 底"""
    names = dict(o='y', b='Y', l='x', r='X', T='Z', B='z')
    return g.box(m, u0, u1, -d1, -d0, z0, z1, ''.join(f for k, f in names.items() if k not in 'b' + skip), ref).get('y')
def pane(g, m, u0, u1, d, z0, z1, seed=0):
    w, h = u1 - u0, z1 - z0
    g.quad(m, [(u0, -d, z0), (u1, -d, z0), (u1, -d, z1), (u0, -d, z1)], uv=[(0, 0), (1, 0), (1, 1), (0, 1)], uv1=[(seed + min(w, 15) / 16, h)] * 4)
DONE = []
def finish(g, extra=(), res=512):
    o = g.build(M, res)
    if extra:
        bpy.ops.object.select_all(action='DESELECT')
        for e in (o, *extra): e.select_set(True)
        bpy.context.view_layer.objects.active = o; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active
    o.name = o.data.name = g.name; DONE.append(o); return o

# ---------- 楼面开间 ----------
B = 1.6
def window(g, a, b, s, t, transom=True):
    pane(g, 'glass', a, b, -.24, s, t)
    for x0, x1, y0, y1 in ((a, a + .06, s, t), (b - .06, b, s, t), (a, b, t - .06, t), (a, b, s, s + .06), ((a + b) / 2 - .025, (a + b) / 2 + .025, s, t)) + (((a, b, t - .55, t - .5),) if transom else ()): box(g, 'frame', x0, x1, -.25, -.17, y0, y1, 'TB' if y1 - y0 > .5 else 'lr')
def opening(g, ww, s, t, h, depth=.3):
    """墙面开一个洞：上下横带、左右墙垛都带进深"""
    box(g, 'wall', -B, B, -depth, 0, 0, s, 'lrB'); box(g, 'wall', -B, B, -depth, 0, t, h, 'lrT')
    box(g, 'wall', -B, -ww / 2, -depth, 0, s, t, 'lTB'); box(g, 'wall', ww / 2, B, -depth, 0, s, t, 'rTB')
g = Group('punched', False); opening(g, 1.8, .85, 2.8, 3.3); window(g, -.9, .9, .85, 2.8); box(g, 'trim', -1.02, 1.02, 0, .13, .74, .85); box(g, 'trim', -B, B, 0, .06, -.06, .1, 'lr'); finish(g)
g = Group('balcony', False); opening(g, 2.3, .08, 2.65, 3.3); window(g, -1.15, 1.15, .08, 2.65)
box(g, 'trim', -1.5, 1.5, 0, 1.15, -.14, .04)
for k in range(14): x = -1.44 + 2.88 * k / 13; box(g, 'frame', x - .013, x + .013, 1.07, 1.1, .04, 1.02, 'TB')
box(g, 'frame', -1.48, 1.48, 1.05, 1.12, 1.02, 1.07)
for s in (-1, 1):
    x = s * 1.46; box(g, 'frame', x - .02, x + .02, 0, 1.1, 1.02, 1.07)
    for k in range(4): box(g, 'frame', x - .013, x + .013, .1 + k * .25, .126 + k * .25, .04, 1.02, 'TB')
finish(g)
g = Group('curtain', False); box(g, 'panel', -B, B, -.2, -.05, 0, .85, 'lrB'); box(g, 'panel', -B, B, -.2, -.05, 3.65, 4, 'lrT'); pane(g, 'glass', -B, B, -.1, .85, 3.65)
for x in (-B, 0): box(g, 'metal', x - .035, x + .035, -.1, .15, 0, 4, 'TB')
box(g, 'frame', -B, B, -.09, -.02, 2.75, 2.8, 'lr'); finish(g)
g = Group('podium', False); opening(g, 2.5, .55, 3.85, 4.5, .42); pane(g, 'glass', -1.25, 1.25, -.34, .55, 3.85)
for x in (-.42, .42): box(g, 'frame', x - .03, x + .03, -.35, -.22, .55, 3.85, 'TB')
box(g, 'frame', -1.25, 1.25, -.35, -.22, 2.9, 2.96, 'lr'); box(g, 'trim', -1.36, 1.36, 0, .1, .43, .55); box(g, 'trim', -B, B, 0, .12, -.08, .14, 'lr'); finish(g)
g = Group('base', False); box(g, 'stone', -B, B, -.1, .05, 0, .6, 'lrB'); box(g, 'wall', -B, B, -.1, 0, .6, 4.6, 'lrT'); box(g, 'trim', -B, B, 0, .1, 4.3, 4.5, 'lr'); finish(g)
g = Group('cap', False); box(g, 'wall', -B, B, -.3, 0, 0, 1.2, 'lr')
for o, a, b in ((.16, -.02, .18), (.3, .18, .36), (.42, .36, .48), (.08, 1.1, 1.24)): box(g, 'trim', -B, B, -.3, o, a, b, 'lr')
g.quad('trim', [(-B, .3, 1.24), (B, .3, 1.24), (B, .3, 0), (-B, .3, 0)][::-1]); finish(g)

# ---------- 店面 ----------
HW, TOP, H = 3.6, 3.3, 4.6
def pillars(g):
    for a, b in ((-HW, -HW + .32), (HW - .32, HW)): box(g, 'wall', a, b, -.5, .06, 0, H)
    box(g, 'panel', -HW + .32, HW - .32, -.3, .16, TOP, H - .12, 'lr'); box(g, 'metal', -HW, HW, -.3, .28, H - .12, H, 'lr')
A = HW - .32
g = Group('front', False); pillars(g); box(g, 'stone', -A, A, -.4, .02, 0, .14, 'lrB'); pane(g, 'shopglass', -A, A, -.21, .14, TOP)
for i in range(4): x = -A + 2 * A * i / 3; box(g, 'metal', x - .02, x + .02, -.25, -.17, 0, TOP, 'TB')
box(g, 'metal', -A / 3 - .17, -A / 3 - .14, -.16, -.12, .8, 1.6); finish(g)
g = Group('front_closed', False); pillars(g)
for k in range(27): box(g, 'shutter', -A, A, -.25, -.16 - .03 * (k % 2), k * .1223, (k + 1) * .1223, 'lr')
finish(g)
for c in 'rg':
    g = Group('awning_' + c, False); n = 12
    for i in range(n):
        x0, x1 = -A + 2 * A * i / n, -A + 2 * A * (i + 1) / n; m = 'awning_' + (c if i % 2 else 'w'); q = [(x0, -1.35, 2.75), (x1, -1.35, 2.75), (x1, -.16, 3.4), (x0, -.16, 3.4)]
        g.quad(m, q); g.quad(m, q[::-1]); g.quad(m, [(x0, -1.35, 2.5), (x1, -1.35, 2.5), (x1, -1.35, 2.75), (x0, -1.35, 2.75)])
    finish(g)

# ---------- 店内：每家一个主体 ----------
def globe(g, x, d, z, r, n=14, m=8):
    P = lambda i, j: (x + r * math.sin(math.pi * j / m) * math.cos(math.tau * i / n), -d + r * math.sin(math.pi * j / m) * math.sin(math.tau * i / n), z - r * math.cos(math.pi * j / m))
    for i in range(n):
        for j in range(m): g.quad('shop_globe', [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], ref=(0, .5, .5))
SHOPS = {}
def interior(style):
    g = Group('shop_' + style); D, z = 4.2, .03
    back = {'counter': 'shop_wood', 'plinth': 'shop_wall', 'shelf': 'shop_wall', 'lounge': 'shop_wood'}[style]
    g.quad(back, [(-A, D, 0), (A, D, 0), (A, D, TOP), (-A, D, TOP)]); g.quad('shop_wall', [(-A, .3, 0), (-A, D, 0), (-A, D, TOP), (-A, .3, TOP)]); g.quad('shop_wall', [(A, D, 0), (A, .3, 0), (A, .3, TOP), (A, D, TOP)])
    g.quad('shop_floor', [(-A, .3, z), (A, .3, z), (A, D, z), (-A, D, z)]); g.quad('shop_wall', [(-A, D, TOP), (A, D, TOP), (A, .3, TOP), (-A, .3, TOP)])
    box(g, 'shop_wall', -A, A, -D + .38, -D + .44, TOP - .32, TOP, 'lrT'); box(g, 'shop_glow', -A + .05, A - .05, -D + .12, -D + .24, TOP - .06, TOP - .02); box(g, 'shop_glow', -A + .6, A - .6, -1.62, -1.58, TOP - .03, TOP - .005)
    if style == 'counter':
        box(g, 'shop_plaster', -2.2, 2.2, -2.9, -2.3, .08, 1.0); box(g, 'shop_top', -2.25, 2.25, -2.95, -2.2, 1.0, 1.05)
        for x in (-1.5, 0, 1.5): box(g, 'metal', x - .008, x + .008, -2.6, -2.584, 2.12, TOP, 'TB'); globe(g, x, -2.59, 2.0, .15)
    elif style == 'plinth':
        for i, h in enumerate((.85, 1.1, .85)): x = (i - 1) * 1.8; box(g, 'shop_wall', x - .26, x + .26, -2.5, -1.98, 0, h, 'B'); box(g, 'shop_wall', x - .13, x + .13, -2.32, -2.16, h, h + (.13, .3, .13)[i], 'B')
    elif style == 'shelf':
        for y in (1.05, 1.75): box(g, 'shop_top', -2.4, 2.4, -D + .01, -D + .32, y, y + .045); box(g, 'shop_led', -2.36, 2.36, -D + .04, -D + .06, y - .02, y - .002)
        box(g, 'shop_plaster', -.9, .9, -2.5, -1.8, 0, .78); box(g, 'shop_top', -.94, .94, -2.54, -1.76, .78, .82)
    else:
        box(g, 'metal', -1, 1, -D + .01, -D + .06, 1, 2.35); box(g, 'shop_plaster', -.97, .97, -D + .06, -D + .07, 1.03, 2.32); box(g, 'shop_top', -1.2, 1.2, -2.6, -2.1, .4, .47)
        for x in (-1, .92): box(g, 'metal', x, x + .08, -2.55, -2.15, 0, .4)
    SHOPS[style] = (finish(g), g)
for s in ('counter', 'plinth', 'shelf', 'lounge'): interior(s)

# ---------- 招牌 ----------
FONT = {k: bpy.data.fonts.load(os.path.join(FONTS, f)) for k, f in dict(cn='NotoSansSC-Bold.otf', en='BarlowCondensed-SemiBold.ttf').items()}
def text(s, m, size, x, d, z, font, maxw=None, side=None):
    cu = bpy.data.curves.new('字', 'FONT'); cu.body = s; cu.size = size; cu.font = FONT[font]; cu.align_x = cu.align_y = 'CENTER'; cu.extrude = .015; cu.resolution_u = 1
    o = bpy.data.objects.new('字', cu); bpy.context.collection.objects.link(o); bpy.context.view_layer.update(); k = min(1, maxw / o.dimensions.x) if maxw else 1; o.scale = (k,) * 3
    o.rotation_euler = (math.pi / 2, 0, 0 if side is None else side * math.pi / 2); o.location = (x, -d, z); cu.materials.append(M[m]); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); n = bpy.data.objects.new('字', me); n.matrix_world = o.matrix_world; bpy.context.collection.objects.link(n); bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT'); n.select_set(True); bpy.context.view_layer.objects.active = n; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    n.data.uv_layers.new(name='UVMap') if not n.data.uv_layers else None; n.data.uv_layers[0].name = 'UVMap'; n.data.uv_layers.new(name='Light'); return n
NAMES = [('夜间汇兑', 'NIGHT FX', 'gold'), ('金店', 'GOLD', 'gold'), ('面馆', 'NOODLES', 'red'), ('钥匙铺', 'KEYS', 'cyan'), ('咖啡', 'COFFEE', 'white'), ('游戏厅', 'ARCADE', 'pink'), ('药房', 'PHARMACY', 'green'), ('便利店', '24H MART', 'white'), ('唱片行', 'RECORDS', 'violet'), ('糖水', 'DESSERT', 'pink'), ('报刊亭', 'NEWS', 'cyan'), ('放映厅', 'CINEMA', 'red'), ('花店', 'FLORIST', 'green'), ('茶餐厅', 'DINER', 'gold')]
BORDER = dict(gold='red', red='gold', cyan='cyan', white='gold', pink='violet', green='gold', violet='pink')
for i, (cn, en, c) in enumerate(NAMES):
    g = Group(f'sign_{i}', False); g.quad('panel', [(-.01, -.17, 3.9), (.01, -.17, 3.9), (.01, -.17, 3.92), (-.01, -.17, 3.92)])
    finish(g, [text(cn, 'neon_' + c, .92, -1.25, .2, 3.88, 'cn', 3.7), text(en, 'neon_white', .62, 1.9, .2, 3.86, 'en', 2.3)])
    g = Group(f'blade_{i}', False); n = len(cn); ch = .98; h = n * ch + 1.0; d0, d1 = .45, 1.65; b = 'neon_' + BORDER[c]
    g.box('panel', -.13, .13, -d1, -d0, 0, h)
    for z in (.5, h - .5): g.box('metal', -.03, .03, -d0, 0, z - .04, z + .04, 'xXzZ')
    for x in (-.15, .15):
        for e0, e1, z0, z1 in ((d0 + .05, d0 + .09, .05, h - .05), (d1 - .09, d1 - .05, .05, h - .05), (d0 + .05, d1 - .05, .05, .09), (d0 + .05, d1 - .05, h - .09, h - .05)): g.box(b, x - .02, x + .02, -e1, -e0, z0, z1)
    t = [text(k, 'neon_' + c, .84, s * .15, (d0 + d1) / 2, h - .28 - ch * (j + .5), 'cn', None, s) for s in (-1, 1) for j, k in enumerate(cn)] + [text(en, 'neon_white', .3, s * .15, (d0 + d1) / 2, .36, 'en', .98, s) for s in (-1, 1)]
    finish(g, t)

# ---------- 路灯和行道树 ----------
def tube(g, m, pts, radii, n=8):
    from mathutils import Vector
    rings = []
    for i, p in enumerate(pts):
        a, b = Vector(pts[max(i - 1, 0)]), Vector(pts[min(i + 1, len(pts) - 1)]); t = (b - a).normalized(); s = t.cross(Vector((0, 0, 1)) if abs(t.z) < .95 else Vector((1, 0, 0))).normalized(); v = s.cross(t)
        rings.append([tuple(Vector(p) + (s * math.cos(math.tau * k / n) + v * math.sin(math.tau * k / n)) * radii[i]) for k in range(n)])
    L = 0
    for i in range(len(pts) - 1):
        for k in range(n): j = (k + 1) % n; g.quad(m, [rings[i][k], rings[i][j], rings[i + 1][j], rings[i + 1][k]][::-1], uv=[(k / n, i), (k / n + .1, i), (k / n + .1, i + 1), (k / n, i + 1)])
g = Group('lamp', False); tube(g, 'lampmetal', [(0, 0, 0), (0, 0, 1.0)], [.17, .13]); tube(g, 'lampmetal', [(0, 0, 1), (0, 0, 8)], [.085, .06])
tube(g, 'lampmetal', [(0, 0, 8), (0, -.18, 8.45), (0, -.7, 8.78), (0, -1.5, 8.92), (0, -2.3, 8.94)], [.05, .05, .045, .04, .04]); g.box('lampmetal', -.17, .17, -3.1, -2.2, 8.9, 9.02); g.box('lamp', -.12, .12, -3.02, -2.28, 8.86, 8.9, 'xXyYz'); finish(g)
def tree(name, seed):
    from mathutils import Vector
    rnd = random.Random(seed); g = Group(name, False); tips = []
    def grow(p, dirv, length, r, depth):
        pts, rad = [tuple(p)], [r]; q, d = Vector(p), Vector(dirv).normalized()
        for i in range(3): d = (d + Vector((rnd.uniform(-.16, .16), rnd.uniform(-.16, .16), rnd.uniform(-.02, .12)))).normalized(); q = q + d * length / 3; pts.append(tuple(q)); rad.append(r * (1 - .17 * (i + 1)))
        tube(g, 'bark', pts, rad, 7 if depth == 0 else 5 if depth < 2 else 3)
        if depth >= 2: tips.extend(Vector(x) for x in pts[1:])
        if depth == 3: return
        n = 4 if depth == 0 else 3; ph = rnd.uniform(0, 6.28)
        for i in range(n): a = ph + math.tau * i / n; s = .62 if depth == 0 else .8; grow(q, d * .75 + Vector((math.cos(a) * s, math.sin(a) * s, .1)), length * rnd.uniform(.62, .8), rad[-1] * .72, depth + 1)
    grow((0, 0, 0), (0, 0, 1), .36, .021, 0)
    top = max(t.z for t in tips); c = sum(tips, Vector()) / len(tips)
    for t in tips:
        for _ in range(3):
            p = t + Vector((rnd.gauss(0, .035), rnd.gauss(0, .035), rnd.gauss(0, .03))); s = rnd.uniform(.05, .085); n = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-.2, 1))).normalized(); u = n.orthogonal().normalized(); u.rotate(__import__('mathutils').Quaternion(n, rnd.uniform(0, 6.28))); v = n.cross(u); k = rnd.randrange(4)
            uv = [(x * .5 + (k % 2) * .5, y * .5 + (k // 2) * .5) for x, y in ((0, 0), (1, 0), (1, 1), (0, 1))]
            g.quad('leaf', [tuple(p + (u * x + v * y) * s) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], uv=uv)
    o = finish(g); o.data.transform(__import__('mathutils').Matrix.Scale(1 / o.dimensions.z, 4) if o.dimensions.z else 1); print(name, '三角面', len(o.data.polygons) * 2)
tree('tree_0', 3); tree('tree_1', 12)

# ---------- 烘焙店内光照 ----------
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; pf = bpy.context.preferences.addons['cycles'].preferences; pf.compute_device_type = 'METAL'; pf.get_devices()
for d in pf.devices: d.use = d.type == 'METAL'
sc.cycles.device = 'GPU'; sc.cycles.samples = SAMPLES; sc.cycles.diffuse_bounces = 4; sc.cycles.use_denoising = False
w = bpy.data.worlds.new('夜空'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.1, .13, .26, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .2
li = bpy.data.lights.new('柔光', 'AREA'); li.energy = 70; li.color = srgb('#ffdcb4'); li.shape = 'RECTANGLE'; li.size = 5; li.size_y = 2.4; lo = bpy.data.objects.new('柔光', li); lo.location = (0, 2.2, 3.2); bpy.context.collection.objects.link(lo)
def smooth(c, ids):
    for step in (1, 2, 3):
        acc, ws = c.copy(), np.ones(ids.shape, np.float32)
        for sh in ((0, step), (0, -step), (step, 0), (-step, 0), (step, step), (-step, -step), (step, -step), (-step, step)): k = (np.roll(ids, sh, (0, 1)) == ids) * .8; acc += np.roll(c, sh, (0, 1)) * k[..., None]; ws += k
        c = np.where((ids > 0)[..., None], acc / ws[..., None], c)
    inside = ids > 0
    for _ in range(3):
        for sh in ((0, 1), (0, -1), (1, 0), (-1, 0)): src = np.roll(inside, sh, (0, 1)) & ~inside; c[src] = np.roll(c, sh, (0, 1))[src]; inside = inside | src
    return c
R = 512; atlas = np.zeros((R * 2, R * 2, 3), np.float32)
for i, (style, (o, g)) in enumerate(SHOPS.items()):
    for other in DONE: other.hide_render = other != o
    img = bpy.data.images.new(style, R, R, float_buffer=True, alpha=False); img.colorspace_settings.name = 'Non-Color'
    for s in o.material_slots: nt = s.material.node_tree; n = nt.nodes.get('烘焙') or nt.nodes.new('ShaderNodeTexImage'); n.name = '烘焙'; n.image = img; nt.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; o.data.uv_layers.active = o.data.uv_layers['Light']
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=2, use_clear=True, uv_layer='Light')
    a = np.empty(R * R * 4, np.float32); img.pixels.foreach_get(a); x, y = i % 2 * R, i // 2 * R; atlas[y:y + R, x:x + R] = smooth(a.reshape(R, R, 4)[..., :3], g.ids)
    uv = np.empty(len(o.data.loops) * 2, np.float32); o.data.uv_layers['Light'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2) * .5 + (i % 2 * .5, i // 2 * .5); o.data.uv_layers['Light'].data.foreach_set('uv', uv.astype(np.float32).ravel()); o.data.uv_layers.active = o.data.uv_layers['UVMap']
enc = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.power(np.maximum(v, 1e-8), 1 / 2.4) - .055)
print('店内亮度 中位', float(np.median(atlas[atlas > 1e-4])), '高位', float(np.percentile(atlas, 99.5)))
SCALE = 3.0; px = np.ones((R * 2, R * 2, 4), np.float32); px[..., :3] = enc(np.clip(atlas / SCALE, 0, 1))
out = bpy.data.images.new('店内光照', R * 2, R * 2, alpha=False); out.colorspace_settings.name = 'Non-Color'; out.pixels.foreach_set(px.ravel()); out.filepath_raw = os.path.join(OUT, 'shop-light.png'); out.file_format = 'PNG'; out.save()

# ---------- 叶簇贴图：四种小枝，带透明通道 ----------
N = 512; yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); leaf = np.zeros((N, N, 4), np.float32); leaf[..., :3] = (.17, .24, .1); rnd = random.Random(9)
for cell in range(4):
    ox, oy = cell % 2 * 256 + 128, cell // 2 * 256 + 128
    for _ in range(26):
        r = 92 * math.sqrt(rnd.random()); a = rnd.uniform(0, 6.283); cx, cy = ox + r * math.cos(a), oy + r * math.sin(a); t = a + rnd.uniform(-.7, .7); ln, wd = rnd.uniform(20, 32), rnd.uniform(9, 14)
        u = ((xx - cx) * math.cos(t) + (yy - cy) * math.sin(t)) / ln; v = (-(xx - cx) * math.sin(t) + (yy - cy) * math.cos(t)) / wd; m = (np.abs(u) < 1) & (np.abs(v) < (1 - u * u)); k = rnd.uniform(.7, 1.3); vein = 1 - .25 * (np.abs(v) < .07)
        for ch, base in enumerate((.20, .29, .11)): leaf[..., ch][m] = (base * k * vein)[m] if ch != 0 else (base * k * rnd.uniform(.9, 1.2) * vein)[m]
        leaf[..., 3][m] = 1
im = bpy.data.images.new('叶簇', N, N, alpha=True); im.pixels.foreach_set(leaf.ravel()); im.filepath_raw = os.path.join(OUT, 'leaf.png'); im.file_format = 'PNG'; im.save()

for m in M.values():
    n = m.node_tree.nodes.get('烘焙')
    if n: m.node_tree.nodes.remove(n)
bpy.ops.object.select_all(action='DESELECT')
for o in DONE: o.hide_render = False; o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'kit.glb'), use_selection=True, export_format='GLB', export_yup=True, export_animations=False, export_normals=True)
print('零件', {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in DONE if not o.name.startswith(('sign_', 'blade_'))}); print('导出', round(os.path.getsize(os.path.join(OUT, 'kit.glb')) / 1e6, 2), 'MB')
