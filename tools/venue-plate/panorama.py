"""窗外 360° 夜城全景，供 stage.py 的 night() 按视线方向取图。

用法：blender -b --factory-startup -P panorama.py -- 任一导出场所.json 素材目录 [宽度]
输出 素材目录/夜城全景.exr。楼群沿用 stage.city，近处高楼让仰视的高窗也能看到楼身。
"""
import math, os, random, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from stage import Stage

source, assets, *rest = sys.argv[sys.argv.index('--') + 1:]; width = int(rest[0]) if rest else 6144
s = Stage(source, assets)
s.city(near=250, far=2200, count=1700, seed=23, ground=-30, tall=330, fine=1, haze=.5, lamps=1.25)
# 脚下的低层街区：俯视的窗看到屋顶、街道、路灯和车灯，而不是一片空地
r = random.Random(5); lots, lamps, heads, tails, glow = [], [], [], [], []; step, road, ground = 84, 20, -30
for i in range(-9, 10):
    for j in range(-9, 10):
        x, z = i * step, j * step; far = math.hypot(x, z)
        if 135 < far < 640: lots += [(x + a * 16, z + b * 16, r.uniform(22, 30), r.uniform(22, 30), r.uniform(8, 24) + far * .03, 0) for a in (-1, 1) for b in (-1, 1)]
    if abs(i) > 8: continue
    c = (i + .5) * step
    for k in range(-34, 35):
        t = k * 22
        for side in (-1, 1): lamps += [(c + side * 8, ground + 8, t, .9, .3, .9), (t, ground + 8, c + side * 8, .9, .3, .9)]
        if r.random() < .8: heads.append((c + 3, ground + 1, t + r.uniform(-9, 9), 1.5, .5, .4)); tails.append((c - 3, ground + 1, t + r.uniform(-9, 9), 1.5, .4, .4))
        if r.random() < .8: heads.append((t + r.uniform(-9, 9), ground + 1, c - 3, .4, .5, 1.5)); tails.append((t + r.uniform(-9, 9), ground + 1, c + 3, .4, .4, 1.5))
    glow += [(c, ground + .05, 0, road, .02, 1600), (0, ground + .05, c, 1600, .02, road)]
s.city(near=0, far=2200, ground=ground, tall=60, fine=1, haze=.5, lamps=1.0, floor=False, lots=lots)
for name, tint, power, group in (('街灯', '#ffbe7a', 9, lamps), ('车头灯', '#fff1d8', 7, heads), ('车尾灯', '#ff3a24', 4, tails), ('街面', '#7a5230', .55, glow)): s.boxes(s.glow(name, tint, power), group, 0, s.far)
d = bpy.data.cameras.new('全景'); o = bpy.data.objects.new('全景', d); s.scene.collection.objects.link(o); s.scene.camera = o
o.rotation_euler = (math.pi / 2, 0, 0); d.type = 'PANO'; d.clip_end = 6000
(d if hasattr(d, 'panorama_type') else d.cycles).panorama_type = 'EQUIRECTANGULAR'
s.half = (2, 1); path = os.path.join(assets, '夜城全景'); s.scene.cycles.use_denoising = False
s.render(path, width, 24)
# 玻璃和空气让远处灯光略微化开：叠一层小模糊和一层光晕
i = bpy.data.images.load(path + '.exr'); w, h = i.size; a = np.empty(w * h * 4, np.float32); i.pixels.foreach_get(a); a = a.reshape(h, w, 4)
def blur(q, r):
    k = np.exp(-np.arange(-2 * r, 2 * r + 1) ** 2 / (2 * r * r)).astype(np.float32); k /= k.sum()
    for axis in (0, 1): q = sum(np.roll(q, n - 2 * r, axis) * v for n, v in enumerate(k))
    return q
c = a[..., :3]; small = blur(c.reshape(h // 8, 8, w // 8, 8, 3).mean((1, 3)), 2)  # 光晕在八分之一尺寸上算
a[..., :3] = .60 * c + .28 * blur(c, 1) + .12 * small.repeat(8, 0).repeat(8, 1)
i.pixels.foreach_set(a.ravel()); i.filepath_raw = path + '.exr'; i.file_format = 'OPEN_EXR'; i.save(); print('全景', w, h, float(c.mean()), float(np.percentile(c, 99.5)))
