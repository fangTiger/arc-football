# 汇兑所与交易所的写实外壳：石材柱廊、玻璃门厅和烘焙灯光。占地、入口和高度沿用城市里的原楼。
# 用法：Blender -b --factory-startup -P landmarks.py -- 输出目录 [采样数] [贴图边长]
import bpy, sys, os, math, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from solid import Solid
OUT, *REST = sys.argv[sys.argv.index('--') + 1:]
SAMPLES = int(REST[0]) if REST else 192
RES = int(REST[1]) if len(REST) > 1 else 2048
os.makedirs(OUT, exist_ok=True); bpy.ops.wm.read_factory_settings(use_empty=True)
srgb = lambda h: tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))
# 名称顺序即写入文件的材质编号，网页端 landmarks.js 按同一顺序取色。[颜色, 自发光]
MATS = dict(limestone=('#b5a88f', 0), carved=('#c4b79d', 0), granite=('#6f6a63', 0), floor=('#8a8073', 0), bronze=('#6b4c2c', 0), dark=('#25262a', 0),
    marble=('#cbbfa9', 0), wood=('#6e4a2e', 0), glow=('#ffcf96', 9), cool=('#dfeaff', 6), lantern=('#ffd6a0', 14), slate=('#3d434b', 0), leather=('#2f4a48', 0))
M = {}
for name, (color, emit) in MATS.items():
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(color), 1); b.inputs['Roughness'].default_value = .8
    if emit: b.inputs['Emission Color'].default_value = (*srgb(color), 1); b.inputs['Emission Strength'].default_value = emit
    M[name] = m
LIGHTS = []
def lamp(kind, x, y, z, energy, color='#ffc27e', size=.3, aim=None, angle=60, blend=.6):
    li = bpy.data.lights.new('灯', kind); li.energy = energy; li.color = srgb(color)
    if kind == 'SPOT': li.spot_size = math.radians(angle); li.spot_blend = blend; li.shadow_soft_size = size
    elif kind == 'AREA': li.size = size
    else: li.shadow_soft_size = size
    o = bpy.data.objects.new('灯', li); o.location = (x, -z, y); bpy.context.collection.objects.link(o)
    if aim:
        from mathutils import Vector
        d = Vector((aim[0] - x, -(aim[2] - z), aim[1] - y)); o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    LIGHTS.append(o)

def stairs(g, x0, x1, y0, y1, z_front, z_back, n, mat='granite'):
    rise, tread = (y1 - y0) / n, (z_front - z_back) / n
    for i in range(n):
        z = z_front - i * tread; y = y0 + i * rise
        g.quad(mat, [(x0, y, z), (x1, y, z), (x1, y + rise, z), (x0, y + rise, z)], dens=.6)
        g.quad(mat, [(x0, y + rise, z), (x1, y + rise, z), (x1, y + rise, z - tread), (x0, y + rise, z - tread)], dens=.8)

def rail(g, points, h=.95, r=.035):
    """扶手：竖杆加一根顺坡的横杆"""
    at = (g.chart(.4, .4), (.5, .5))
    for x, y, z in points: g.box('bronze', x - r, x + r, y, y + h, z - r, z + r, 'xXzZ', light=None, dens=.3)
    for (xa, ya, za), (xb, yb, zb) in zip(points, points[1:]):
        for dx0, dx1, dy0, dy1 in ((-.05, .05, h, h), (-.05, -.05, h - .06, h), (.05, .05, h - .06, h)):
            p = [(xa + dx0, ya + dy1 if dx0 == dx1 else ya + dy0, za), (xa + dx1, ya + dy0, za), (xb + dx1, yb + dy0, zb), (xb + dx0, yb + dy1 if dx0 == dx1 else yb + dy0, zb)]
            g.quad('bronze', p if dx0 != -.05 or dx0 != dx1 else p[::-1], dens=.5)

def wall(g, mat, x0, x1, y0, y1, z, holes, depth=.6, back=None):
    """朝前的墙面开洞：holes 为 [(左, 右, 下, 上)]，洞壁按 depth 收进"""
    xs = sorted({x0, x1, *(v for h in holes for v in h[:2])}); ys = sorted({y0, y1, *(v for h in holes for v in h[2:])})
    for a, b in zip(xs, xs[1:]):
        run = None
        for c, d in [*zip(ys, ys[1:]), (None, None)]:
            solid = c is not None and not any(h[0] <= a and b <= h[1] and h[2] <= c and d <= h[3] for h in holes)
            if solid: run = (run[0], d) if run else (c, d)
            elif run: g.quad(mat, [(a, run[0], z), (b, run[0], z), (b, run[1], z), (a, run[1], z)]); run = None
    for a, b, c, d in holes: reveal(g, mat, a, b, c, d, z, depth)
def reveal(g, mat, a, b, c, d, z, depth):
    w = z - depth
    g.quad(mat, [(a, c, z), (a, c, w), (a, d, w), (a, d, z)][::1]); g.quad(mat, [(b, c, w), (b, c, z), (b, d, z), (b, d, w)])
    g.quad(mat, [(a, d, w), (b, d, w), (b, d, z), (a, d, z)]); g.quad(mat, [(a, c, z), (b, c, z), (b, c, w), (a, c, w)])

def dentils(g, mat, x0, x1, y0, y1, z0, z1, step=.62, side=None):
    """齿饰：side 为空时沿 x 排列，否则沿 z 排列并朝 side 方向"""
    n = max(1, round((x1 - x0) / step)); c = g.chart((x1 - x0) * .5, .3); g_ = (x1 - x0) / n
    for i in range(n):
        a = x0 + g_ * (i + .22); b = a + g_ * .56; at = (c, ((i + .5) / n, .5))
        if side is None: g.box(mat, a, b, y0, y1, z0, z1, 'xXyZ', light=at)
        else: g.box(mat, *sorted((z0 * side, z1 * side)), y0, y1, a, b, ('X' if side > 0 else 'x') + 'yzZ', light=at)
    # 这一条看不见的底面负责接收光照
    if side is None: g.quad(mat, [(x0, y0, z0 + .02), (x1, y0, z0 + .02), (x1, y1, z0 + .02), (x0, y1, z0 + .02)], light=(c, [(0, 0), (1, 0), (1, 1), (0, 1)]))
    else:
        x = (z0 + .02) * side; q = [(x, y0, x1), (x, y0, x0), (x, y1, x0), (x, y1, x1)]; st = [(1, 0), (0, 0), (0, 1), (1, 1)]
        g.quad(mat, q if side > 0 else [q[1], q[0], q[3], q[2]], light=(c, st if side > 0 else [st[1], st[0], st[3], st[2]]))

def leaf(g, mat, x, y, z, yaw, w, h, out, light, lean=.0):
    """一片外翻的叶：三段折面"""
    c, s = math.cos(yaw), math.sin(yaw); rows = []
    for t, k, o in ((0, .8, 0), (.55, 1, .12 * out + lean * .5), (.88, .72, .62 * out + lean), (1, .1, out + lean)):
        yy = y + h * t if t < 1 else y + h * .8
        rows.append([(x + c * w * k * u + s * (o + (.05 if u == 0 else 0)), yy, z - s * w * k * u + c * (o + (.05 if u == 0 else 0))) for u in (-.5, 0, .5)])
    for i, shade in enumerate((.8, 1., 1.15)): g.grid(mat, rows[i:i + 2], light=light, shade=shade)

def column(g, x, z, y0, y1, r0, r1, mat='carved', flutes=20):
    """带凹槽的科林斯柱：柱础、收分柱身、两层叶饰和顶板"""
    b = r0 * 1.42
    g.box('limestone', x - b, x + b, y0, y0 + .5, z - b, z + b, 'xXYZz', dens=1.4)
    k = r0; g.lathe(mat, x, z, [(k * 1.36, y0 + .5), (k * 1.42, y0 + .62), (k * 1.36, y0 + .76), (k * 1.16, y0 + .82), (k * 1.13, y0 + .92), (k * 1.22, y0 + 1.02), (k * 1.15, y0 + 1.12), (k * 1.02, y0 + 1.16)], 28, (1.4, 1.6))
    top = y1 - 2.15; rows = []
    for t in (0, .02, .3, .55, .8, .985, 1):
        r = r0 + (r1 - r0) * t ** 1.5; cut = 0 if t in (0, 1) else 1; ring = []
        for f in range(flutes):
            for u, d in ((0, 0), (.18, 0), (.36, .072), (.59, .1), (.82, .072)):
                a = math.tau * (f + u) / flutes; q = r * (1 - d * cut); ring.append((x + q * math.sin(a), y0 + 1.16 + (top - y0 - 1.16) * t, z + q * math.cos(a)))
        rows.append(ring)
    g.grid(mat, rows, True, (3.2, .9))
    g.lathe(mat, x, z, [(r1, top), (r1 * 1.12, top + .05), (r1 * 1.12, top + .15), (r1 * .98, top + .2), (r1 * 1., top + 1.), (r1 * 1.18, top + 1.6), (r1 * 1.42, top + 1.85)], 20, (1.4, 1.4))
    for tier, (yy, h, o) in enumerate(((top + .2, .85, .34), (top + .55, 1.05, .46))):
        for i in range(8):
            a = math.tau * (i + tier * .5) / 8; c = g.chart(.5, .5); at = (c, (.5, .5))
            px, pz = x + r1 * 1.02 * math.sin(a), z + r1 * 1.02 * math.cos(a)
            leaf(g, mat, px, yy, pz, a, .62, h, o, at)
            q = [(px + math.cos(a) * u, yy + v, pz - math.sin(a) * u) for u, v in ((-.2, .1), (.2, .1), (.2, h * .8), (-.2, h * .8))]
            e = .1; g.quad(mat, [(p[0] + math.sin(a) * e, p[1], p[2] + math.cos(a) * e) for p in q], light=(c, [(0, 0), (1, 0), (1, 1), (0, 1)]))
    for sx in (-1, 1):   # 四角的涡卷
        for sz in (-1, 1):
            a = math.atan2(sx, sz); cx, cz = x + sx * r1 * 1.08, z + sz * r1 * 1.08; ring = []
            for off in (-.14, .14): ring.append([(cx + math.cos(a) * off + math.sin(a) * .27 * math.sin(math.tau * k / 12), top + 1.55 + .27 * math.cos(math.tau * k / 12), cz - math.sin(a) * off + math.cos(a) * .27 * math.sin(math.tau * k / 12)) for k in range(12)])
            g.grid(mat, ring[::-1], True); g.quad(mat, [ring[1][k] for k in (0, 3, 6, 9)]); g.quad(mat, [ring[0][k] for k in (9, 6, 3, 0)])
    a = r1 * 1.5; g.box(mat, x - a, x + a, top + 1.85, y1, z - a, z + a, 'xXyzZ', dens=1.4)

def lantern(g, x, y, z, h=5.6):
    """台座上的铜灯柱"""
    g.box('granite', x - .8, x + .8, y, y + .85, z - .8, z + .8, 'xXYzZ')
    g.lathe('bronze', x, z, [(.5, y + .85), (.5, y + 1.), (.26, y + 1.15), (.2, y + 1.5), (.24, y + 1.6), (.15, y + 1.75), (.11, y + h - .5), (.2, y + h - .4), (.12, y + h - .25), (.42, y + h)], 12, (1, .6))
    t = y + h; at = (g.chart(.4, .4), (.5, .5))
    for i in range(6):
        a, b = math.tau * i / 6, math.tau * (i + 1) / 6; P = lambda r, yy, q: (x + r * math.sin(q), yy, z + r * math.cos(q))
        g.quad('lantern', [P(.36, t + .05, a), P(.36, t + .05, b), P(.52, t + 1.15, b), P(.52, t + 1.15, a)], light=at)
        e = .06; g.quad('bronze', [P(.39, t, a - e), P(.39, t, a + e), P(.56, t + 1.2, a + e), P(.56, t + 1.2, a - e)], light=at)
        g.quad('bronze', [P(.66, t + 1.18, a), P(.66, t + 1.18, b), P(.16, t + 1.62, b), P(.16, t + 1.62, a)], dens=.8)
    g.lathe('bronze', x, z, [(.12, t + 1.6), (.17, t + 1.75), (.02, t + 2.05)], 8, (.6, .6))
    lamp('POINT', x, t + .6, z, 260, '#ffc98e', .35)

exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'landmark_fx.py')).read())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'landmark_exchange.py')).read())

# ---------- 烘焙与导出 ----------
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; pf = bpy.context.preferences.addons['cycles'].preferences; pf.compute_device_type = 'METAL'; pf.get_devices()
for d in pf.devices: d.use = d.type == 'METAL'
sc.cycles.device = 'GPU'; sc.cycles.samples = SAMPLES; sc.cycles.diffuse_bounces = 4; sc.cycles.use_denoising = False; sc.cycles.sample_clamp_indirect = 6
w = bpy.data.worlds.new('夜空'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.12, .13, .2, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .16
def smooth(c, ids):
    """只在同一分块内平滑，再向外扩两像素防止接缝"""
    for step in (1, 2):
        acc, ws = c.copy(), np.ones(ids.shape, np.float32)
        for sh in ((0, step), (0, -step), (step, 0), (-step, 0)): k = (np.roll(ids, sh, (0, 1)) == ids) * .6; acc += np.roll(c, sh, (0, 1)) * k[..., None]; ws += k
        c = np.where((ids > 0)[..., None], acc / ws[..., None], c)
    inside = ids > 0
    for _ in range(2):
        for sh in ((0, 1), (0, -1), (1, 0), (-1, 0)): src = np.roll(inside, sh, (0, 1)) & ~inside; c[src] = np.roll(c, sh, (0, 1))[src]; inside = inside | src
    return c
enc = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.power(np.maximum(v, 1e-8), 1 / 2.4) - .055)
SCALE = 6.; info = dict(scale=SCALE, materials=list(MATS), models={}); blob = bytearray()
ONLY = os.environ.get('LANDMARK')
for name, make in dict(fx=make_fx, exchange=make_exchange).items():
    if ONLY and ONLY != name: continue
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    LIGHTS.clear(); g = make(); o = g.build(M, RES)
    img = bpy.data.images.new(name, RES, RES, float_buffer=True, alpha=False); img.colorspace_settings.name = 'Non-Color'
    for s in o.material_slots: nt = s.material.node_tree; n = nt.nodes.get('烘焙') or nt.nodes.new('ShaderNodeTexImage'); n.name = '烘焙'; n.image = img; nt.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0, use_clear=True, uv_layer='Light')
    a = np.empty(RES * RES * 4, np.float32); img.pixels.foreach_get(a); a = smooth(a.reshape(RES, RES, 4)[..., :3], g.ids)
    print(name, '亮度 中位', round(float(np.median(a[g.ids > 0])), 3), '高位', round(float(np.percentile(a[g.ids > 0], 99)), 2))
    px = np.ones((RES, RES, 4), np.float32); px[..., :3] = enc(np.clip(a / SCALE, 0, 1))
    out = bpy.data.images.new(name + '光照', RES, RES, alpha=False); out.colorspace_settings.name = 'Non-Color'; out.pixels.foreach_set(px.ravel()); out.filepath_raw = os.path.join(OUT, f'landmark-{name}.webp'); out.file_format = 'WEBP'; out.save(quality=90)
    # 每块面四个顶点：位置 3×int16（2 毫米）、材质 uint8、明暗 uint8、光照坐标 2×uint16；法线由网页端按面计算
    n = len(g.co); v = np.zeros(n * 4, dtype=[('p', '<i2', 3), ('m', 'u1'), ('s', 'u1'), ('uv', '<u2', 2)])
    v['p'] = np.round(np.array(g.co).reshape(-1, 3) * 500); index = [list(MATS).index(m) for m in g.mats]
    v['m'] = np.repeat(np.array(index)[g.mat], 4); v['s'] = np.repeat(np.clip(np.array(g.shade) * 200, 0, 255), 4); v['uv'] = np.round(g.uv.reshape(-1, 2) * 65535)
    info['models'][name] = dict(offset=len(blob), quads=n); blob += v.tobytes()
open(os.path.join(OUT, 'landmarks.bin'), 'wb').write(blob); json.dump(info, open(os.path.join(OUT, 'landmarks.json'), 'w'))
print('导出', round(len(blob) / 1e6, 2), 'MB', info['models'])
