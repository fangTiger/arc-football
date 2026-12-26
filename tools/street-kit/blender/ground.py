# 烘焙街面光照图，并生成路缘距离图。
# 用法：Blender -b --factory-startup -P ground.py -- 街景计划.json 输出目录 图片边长 采样数
# 环境变量 KERB=1 时只重算路缘，保留已有的光照图
import bpy, sys, os, json, math, time
import numpy as np
PLAN, OUT, RES, SAMPLES = sys.argv[sys.argv.index('--') + 1:][:4]; RES, SAMPLES = int(RES), int(SAMPLES)
data = json.load(open(PLAN)); plan = data['plan']; area = plan['area']; half = area['r'] + 12; WHOLE = area['r'] > 1000
for other in data.get('inner', []):  # 外城的图覆盖全城，把四个城区的楼和灯一并算进来
    plan['buildings'] += other['buildings']; plan['lamps'] += other['lamps']
X0, Z0, SIZE = area['x'] - half, area['z'] - half, half * 2
os.makedirs(OUT, exist_ok=True); bpy.ops.wm.read_factory_settings(use_empty=True); T0 = time.time()
srgb = lambda h: tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))
def mat(name, color):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*srgb(color), 1); b.inputs['Roughness'].default_value = .9; return m
WALL, GROUND = mat('墙', '#6f685f'), mat('地', '#5a5650')
# 世界坐标 (x, y, z) 换到 Blender 的 (x, -z, y)
def boxes(name, items, m):
    v, f = [], []
    for x, z, w, d, y0, y1, rot in items:
        c, s, b = math.cos(rot), math.sin(rot), len(v)
        for y in (y0, y1):
            for u, q in ((-1, -1), (1, -1), (1, 1), (-1, 1)): du, dv = u * w / 2, q * d / 2; v.append((x + du * c + dv * s, -(z - du * s + dv * c), y))
        f += [(b, b + 1, b + 2, b + 3), (b + 7, b + 6, b + 5, b + 4)] + [(b + i, b + 4 + i, b + 4 + (i + 1) % 4, b + (i + 1) % 4) for i in range(4)]
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.materials.append(m); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
B = plan['buildings']; boxes('楼', [(b['x'], b['z'], b['w'], b['d'], 0, min(b['h'], 40), b['rot']) for b in B], WALL)
boxes('雨棚', [(s['x'] + math.sin(s['yaw']) * .75, s['z'] + math.cos(s['yaw']) * .75, s['width'], 1.2, 2.75, 2.85, s['yaw']) for b in B for s in b['shops'] if s['awning']], WALL)
cu, cv = math.cos, math.sin
for s in data['sites']:
    if abs(s['x'] - area['x']) < half and abs(s['z'] - area['z']) < half: boxes('场所', [(s['x'], s['z'], (s['right'] - s['left']) * .62, (s['front'] - s['back']) * .5, 0, 18, -s['angle'])], WALL)
me = bpy.data.meshes.new('地面'); y0, y1 = -(Z0 + SIZE), -Z0; me.from_pydata([(X0, y0, .01), (X0 + SIZE, y0, .01), (X0 + SIZE, y1, .01), (X0, y1, .01)], [], [(0, 1, 2, 3)]); me.materials.append(GROUND); me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.array([0, 0, 1, 0, 1, 1, 0, 1], np.float32))
ground = bpy.data.objects.new('地面', me); bpy.context.collection.objects.link(ground)

# ---------- 灯 ----------
# 灯只登记参数，烘焙每一块时才建附近的几盏；同样参数的灯共用一份数据
LIGHTS, SHARED = [], {}
def light(kind, x, y, z, color, power, yaw=None, pitch=0, **kw): LIGHTS.append((kind, x, y, z, color, power, yaw, pitch, tuple(sorted(kw.items()))))
def lamp_object(spec):
    kind, x, y, z, color, power, yaw, pitch, kw = spec; kw = tuple((k, round(v, 1) if k == 'size' else v) for k, v in kw); key = (kind, color, power, kw)
    if key not in SHARED:
        li = SHARED[key] = bpy.data.lights.new('灯', kind); li.color = srgb(color); li.energy = power
        for k, v in sorted(kw, key=lambda item: item[0] != 'shape'): setattr(li, k, v)
    o = bpy.data.objects.new('灯', SHARED[key]); o.location = (x, -z, y); bpy.context.collection.objects.link(o)
    if yaw is not None: o.rotation_euler = (math.pi / 2 - pitch, 0, yaw)
    return o
TINT = ['#ffae3a', '#ffae3a', '#ff2b22', '#25d8ff', '#ffeeda', '#ff2f7d', '#35ff9a', '#ffeeda', '#8f4dff', '#ff2f7d', '#25d8ff', '#ff2b22', '#35ff9a', '#ffae3a']
for b in B:
    for s in b['shops']:
        if s['name'] < 0: continue
        nx, nz = math.sin(s['yaw']), math.cos(s['yaw']); cool = data['shops'][s['name']]['cool']
        # 面光朝外：沿法线照向街面，稍向下
        light('AREA', s['x'] + nx * .1, 1.75, s['z'] + nz * .1, '#fff0dc' if cool else '#ffcf9e', 62, s['yaw'] + math.pi, .5, shape='RECTANGLE', size=s['width'] * .84, size_y=2.4)
        light('AREA', s['x'] + nx * .5, 3.9, s['z'] + nz * .5, TINT[s['name']], 9, s['yaw'] + math.pi, 1.0, shape='RECTANGLE', size=2.4, size_y=.5)
        if s['blade']:
            u = -s['width'] / 2; light('POINT', s['x'] + nz * u + nx * 1.1, 6.4, s['z'] - nx * u + nz * 1.1, TINT[s['name']], 90, shadow_soft_size=.6)
for l in plan['lamps']:
    nx, nz = math.sin(l['yaw']), math.cos(l['yaw']); light('SPOT', l['x'] + nx * 2.65, 8.82, l['z'] + nz * 2.65, '#ffd0a0' if l['warm'] else '#dfe6ff', 7000, spot_size=2.75, spot_blend=1, shadow_soft_size=.25)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; pf = bpy.context.preferences.addons['cycles'].preferences; pf.compute_device_type = 'METAL'; pf.get_devices()
for d in pf.devices: d.use = d.type == 'METAL'
sc.cycles.device = 'GPU'; sc.cycles.samples = SAMPLES; sc.cycles.diffuse_bounces = 2; sc.cycles.use_denoising = False
w = bpy.data.worlds.new('夜空'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.2, .19, .24, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
# 分块烘焙：每块只开附近的灯，灯少则噪点少，也不受显卡单次计算时长限制。整块地面留在下方负责反弹光
REACH, TILE = 75, 256 if WHOLE else 1024; N = max(1, RES // TILE); PX = RES // N; STEP = SIZE / N; c = np.zeros((RES, RES, 3), np.float32)
ground.location.z = -.01; BAKED = mat('烘焙地', '#5a5650'); nt = BAKED.node_tree; n = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = n
KERB = os.environ.get('KERB')
for j in range(0 if KERB else N):
    for i in range(N):
        ax, ay = X0 + i * STEP, y0 + j * STEP; gap = lambda x, y: math.hypot(max(ax - x, 0, x - ax - STEP), max(ay - y, 0, y - ay - STEP))
        if gap(area['x'], -area['z']) > area['r'] + 8: continue
        lamps = [lamp_object(item) for item in LIGHTS if gap(item[1], -item[3]) <= REACH]
        img = bpy.data.images.new('块', PX, PX, float_buffer=True, alpha=False); img.colorspace_settings.name = 'Non-Color'; n.image = img
        me = bpy.data.meshes.new('块'); me.from_pydata([(ax, ay, .01), (ax + STEP, ay, .01), (ax + STEP, ay + STEP, .01), (ax, ay + STEP, .01)], [], [(0, 1, 2, 3)]); me.materials.append(BAKED); me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.array([0, 0, 1, 0, 1, 1, 0, 1], np.float32))
        o = bpy.data.objects.new('块', me); bpy.context.collection.objects.link(o); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0, use_clear=True)
        px = np.empty(PX * PX * 4, np.float32); img.pixels.foreach_get(px); c[j * PX:(j + 1) * PX, i * PX:(i + 1) * PX] = px.reshape(PX, PX, 4)[..., :3]
        bpy.data.objects.remove(o); bpy.data.images.remove(img); print(f'地面 {j * N + i + 1}/{N * N}，灯 {len(lamps)}，{time.time() - T0:.0f} 秒', flush=True)
        for l in lamps: bpy.data.objects.remove(l)
for step, sg in (() if KERB else ((1, 1.2), (2, .5))):  # 边缘保持降噪
    lum = np.log(c.mean(-1) + .01); acc, ws = c.copy(), np.ones(lum.shape, np.float32)
    for dy in (-2, -1, 0, 1, 2):
        for dx in (-2, -1, 0, 1, 2):
            if dx or dy: sh = (dy * step, dx * step); k = np.exp(-((np.roll(lum, sh, (0, 1)) - lum) ** 2) / (2 * sg * sg) - (dx * dx + dy * dy) / 5); acc += np.roll(c, sh, (0, 1)) * k[..., None]; ws += k
    c = acc / ws[..., None]
SCALE = 3.0; print('街面亮度 中位', float(np.median(c)), '高位', float(np.percentile(c, 99.5)), '烘焙', round(time.time() - T0, 1), '秒')
enc = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.power(np.maximum(v, 1e-8), 1 / 2.4) - .055)
def save(rgb, name, fmt):
    px = np.ones((RES, RES, 4), np.float32); px[..., :3] = rgb; o = bpy.data.images.new(name, RES, RES, alpha=False); o.colorspace_settings.name = 'Non-Color'; o.pixels.foreach_set(px.ravel()); o.filepath_raw = os.path.join(OUT, name); o.file_format = fmt; o.save(quality=92) if fmt == 'JPEG' else o.save()
if not KERB: save(enc(np.clip(c / SCALE, 0, 1)), 'ground-light.jpg', 'JPEG')

# ---------- 路缘距离图：红 = 到车道边的距离（路面内为负），绿 = 到场所用地的距离 ----------
g = (np.arange(RES, dtype=np.float32) + .5) / RES * SIZE; XX, ZZ = np.meshgrid(X0 + g, Z0 + SIZE - g); bins = []; last = None
# 距离只在 8 米内有用，每条路、每栋楼只算自己周围的一窗像素，更远处记作 99
def window(x0, x1, z0, z1, pad=26):
    i = lambda v: int(min(RES, max(0, v / SIZE * RES))); return slice(i(Z0 + SIZE - z1 - pad), i(Z0 + SIZE - z0 + pad) + 1), slice(i(x0 - X0 - pad), i(x1 - X0 + pad) + 1)
def merge(full, at, d): np.minimum(full[at], d, full[at])
def full(at, d): out = np.full(XX.shape, 99., np.float32); out[at] = d; return out
for r in plan['roads']:
    (ax, az), (bx, bz) = r['a'], r['b']; dx, dz = bx - ax, bz - az; l2 = dx * dx + dz * dz
    if l2 < .01: continue
    at = window(min(ax, bx) - r['w'] / 2, max(ax, bx) + r['w'] / 2, min(az, bz) - r['w'] / 2, max(az, bz) + r['w'] / 2); xx, zz = XX[at], ZZ[at]
    if not xx.size: continue
    t = np.clip(((xx - ax) * dx + (zz - az) * dz) / l2, 0, 1); d = np.hypot(ax + dx * t - xx, az + dz * t - zz) - r['w'] * .455; an = math.atan2(dz, dx) % math.pi
    # 弧线道路由许多小段首尾相接，归在一起，接缝处不做圆角，否则路缘会呈波浪形
    turn = abs((an - last[1] + math.pi / 2) % math.pi - math.pi / 2) if last else 9
    if last and math.hypot(ax - last[0][0], az - last[0][1]) < .01 and .002 < turn < .35: merge(last[2][1], at, d); last = ((bx, bz), an, last[2]); continue
    for e in bins:
        if min(abs(e[0] - an), math.pi - abs(e[0] - an)) < .2: merge(e[1], at, d); last = ((bx, bz), an, e); break
    else: bins.append([an, full(at, d)]); last = ((bx, bz), an, bins[-1])
field = bins[0][1]
for _, d in bins[1:]: k = 7.; h = np.clip(k - np.abs(field - d), 0, None) / k; field = np.minimum(field, d) - h * h * k * .25  # 平滑合并得到圆角路口
site = np.full(XX.shape, 99., np.float32)
for s in data['sites']:
    dx, dz = XX - s['x'], ZZ - s['z']; u, v = dx * s['cos'] + dz * s['sin'], -dx * s['sin'] + dz * s['cos']; q = np.maximum(np.maximum(s['left'] - u, u - s['right']), np.maximum(s['back'] - v, v - s['front'])); site = np.minimum(site, q)
coast = np.array(data['coast'], np.float32); field = np.minimum(field, ZZ - np.interp(XX, coast[:, 0], coast[:, 1]).astype(np.float32))  # 岸线外是海面
if data.get('canal') and data['canal'].get('plaza'):  # 体育场广场自带铺装
    rx, rz = data['canal']['plaza']; k = np.hypot(XX / rx, ZZ / rz); field = np.minimum(field, (k - 1) * np.maximum(k, 1e-3) / np.maximum(np.hypot(XX / rx ** 2, ZZ / rz ** 2), 1e-6))
if data.get('canal') and data['canal']['points']:  # 运河两岸之间不铺人行道
    water = np.full(XX.shape, 99., np.float32); pts = data['canal']['points']
    for (ax, az), (bx, bz) in zip(pts, pts[1:]): dx, dz = bx - ax, bz - az; t = np.clip(((XX - ax) * dx + (ZZ - az) * dz) / (dx * dx + dz * dz), 0, 1); water = np.minimum(water, np.hypot(ax + dx * t - XX, az + dz * t - ZZ) - data['canal']['w'] / 2)
    field = np.minimum(field, water)
field = np.maximum(field, -site)  # 场所用地与人行道连成一片，路缘沿外侧走
for item in (data.get('canal') or {}).get('more', []):  # 外城的河道、铁路、公园和港口
    if item.get('oval'): cx, cz, rx, rz = item['oval']; dx, dz = XX - cx, ZZ - cz; k = np.hypot(dx / rx, dz / rz); d = (k - 1) * np.maximum(k, 1e-3) / np.maximum(np.hypot(dx / rx ** 2, dz / rz ** 2), 1e-6)
    elif item.get('rect'): q = item['rect']; co, si, dx, dz = math.cos(q['rot']), math.sin(q['rot']), XX - q['x'], ZZ - q['z']; d = np.maximum(np.abs(dx * co - dz * si) - q['w'] / 2, np.abs(dx * si + dz * co) - q['d'] / 2)
    else:
        d = np.full(XX.shape, 99., np.float32)
        for (ax, az), (bx, bz) in zip(item['points'], item['points'][1:]):
            at = window(min(ax, bx) - item['w'] / 2, max(ax, bx) + item['w'] / 2, min(az, bz) - item['w'] / 2, max(az, bz) + item['w'] / 2); xx, zz, dx, dz = XX[at], ZZ[at], bx - ax, bz - az
            if xx.size: t = np.clip(((xx - ax) * dx + (zz - az) * dz) / (dx * dx + dz * dz), 0, 1); merge(d, at, np.hypot(ax + dx * t - xx, az + dz * t - zz) - item['w'] / 2)
    field = np.minimum(field, d)
lot = np.full(XX.shape, 99., np.float32)
for b in B:
    reach = math.hypot(b['w'], b['d']) / 2; at = window(b['x'] - reach, b['x'] + reach, b['z'] - reach, b['z'] + reach); co, si, dx, dz = math.cos(b['rot']), math.sin(b['rot']), XX[at] - b['x'], ZZ[at] - b['z']
    if dx.size: merge(lot, at, np.maximum(np.abs(dx * co - dz * si) - b['w'] / 2, np.abs(dx * si + dz * co) - b['d'] / 2))
rgb = np.stack([np.clip(.5 + f / 16, 0, 1) for f in (field, site, lot)], -1); save(rgb, 'kerb.png', 'PNG')
# 路缘轮廓：逐三角形取零等值线，方向统一为前进方向左侧是人行道
def joined(segs, ends):
    """外城路缘线太碎：首尾相接后，把偏差不到 4 厘米的一串合成一段。"""
    after = {a: i for i, (a, _) in enumerate(ends.tolist())}; following = [after.get(b, -1) for _, b in ends.tolist()]; heads = set(range(len(segs))) - set(following)
    used, out, S4 = bytearray(len(segs)), [], segs.tolist()
    for start in [*heads, *range(len(segs))]:
        if used[start]: continue
        chain, i = [S4[start][:2]], start
        while i >= 0 and not used[i]: used[i] = 1; chain.append(S4[i][2:]); i = following[i]
        at = 0
        while at < len(chain) - 1:
            end = at + 1
            while end + 1 < len(chain) and math.dist(chain[at], chain[end + 1]) < 60:
                (ax, az), (bx, bz) = chain[at], chain[end + 1]; far = math.dist(chain[at], chain[end + 1])
                if far < .01 or any(abs((bx - ax) * (pz - az) - (bz - az) * (px - ax)) > .04 * far for px, pz in chain[at + 1:end + 1]): break
                end += 1
            out.append(chain[at] + chain[end]); at = end
    return np.array(out)
st = 2 if WHOLE else 5; F, PX, PZ, SI = field[::st, ::st], XX[::st, ::st], ZZ[::st, ::st], site[::st, ::st]; segs, ends = [], []; VI = np.arange(F.size).reshape(F.shape)
cut = lambda a: (a[:-1, :-1], a[:-1, 1:], a[1:, 1:], a[1:, :-1])
for tri in ((0, 1, 2), (0, 2, 3)):
    f, px, pz, sd, vi = ([cut(a)[k].ravel() for k in tri] for a in (F, PX, PZ, SI, VI))
    for k in range(3):
        i, j, l = k, (k + 1) % 3, (k + 2) % 3
        for sign in (1, -1):
            m = (f[i] * sign > 0) & (f[j] * sign <= 0) & (f[l] * sign <= 0)
            pts = []
            for o in (j, l): t = f[i][m] / (f[i][m] - f[o][m]); pts.append((px[i][m] + (px[o][m] - px[i][m]) * t, pz[i][m] + (pz[o][m] - pz[i][m]) * t))
            (ax, az), (bx, bz) = pts; side = ((bx - ax) * (pz[i][m] - az) - (bz - az) * (px[i][m] - ax)) * sign; flip = side > 0
            segs.append(np.stack([np.where(flip, bx, ax), np.where(flip, bz, az), np.where(flip, ax, bx), np.where(flip, az, bz)], 1))
            # 端点落在网格边上，用边两端的顶点编号标识，便于首尾相接
            ea, eb = (np.minimum(vi[i][m], vi[o][m]) * F.size + np.maximum(vi[i][m], vi[o][m]) for o in (j, l)); ends.append(np.stack([np.where(flip, eb, ea), np.where(flip, ea, eb)], 1))
segs = np.concatenate(segs)
if WHOLE: segs = joined(segs, np.concatenate(ends))
segs = segs[np.hypot(segs[:, 0] - area['x'], segs[:, 1] - area['z']) < area['r'] + 8]
for other in data.get('inner', []): segs = segs[np.hypot(segs[:, 0] - other['area']['x'], segs[:, 1] - other['area']['z']) > other['area']['r'] + 8]  # 四个城区有自己更细的路缘
segs = segs[np.hypot(segs[:, 2] - segs[:, 0], segs[:, 3] - segs[:, 1]) > .03]
np.round((segs - [X0, Z0, X0, Z0]) / SIZE * 65535).astype('<u2').tofile(os.path.join(OUT, 'kerb.bin')); print('路缘线段', len(segs))
json.dump(dict(rect=[X0, Z0, SIZE], area=area, scale=SCALE, shopScale=3.0, fingerprint=data['fingerprint']), open(os.path.join(OUT, 'ground.json'), 'w')); print('总用时', round(time.time() - T0, 1), '秒')
