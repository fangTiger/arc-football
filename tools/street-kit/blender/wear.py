# 街道做旧零件：窗下空调外机、消防梯、落水管和架空电线。材质名沿用零件库，由网页端着色。
# 用法：Blender -b --factory-startup -P wear.py -- 输出目录
# 局部坐标与 kit.py 相同：沿墙为 x，朝外为 -y（导出后是 +z），向上为 z
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo import Group
OUT = sys.argv[sys.argv.index('--') + 1]
os.makedirs(OUT, exist_ok=True); bpy.ops.wm.read_factory_settings(use_empty=True)
M = {name: bpy.data.materials.new(name) for name in ('metal', 'frame', 'panel', 'trim', 'shutter', 'awning_w')}
DONE = []

def box(g, m, x0, x1, d0, d1, z0, z1, faces='xXyzZ'):
    """d 为朝外的距离，默认不生成贴墙的背面"""
    g.box(m, x0, x1, -d1, -d0, z0, z1, faces)
def finish(g):
    o = g.build(M, 256); o.name = o.data.name = g.name; DONE.append(o)

# 空调外机：米白机身、圆形风口、铁架和一段垂下的软管。原点在窗台下沿正中
g = Group('ac', False)
box(g, 'awning_w', -.42, .42, .07, .41, -.62, -.06)
n = 14
for k in range(n):
    a, b = math.tau * k / n, math.tau * (k + 1) / n; c = lambda t, r: (-.10 + r * math.cos(t), -.414, -.34 + r * math.sin(t))
    g.quad('panel', [c(a, .02), c(b, .02), c(b, .225), c(a, .225)][::-1])
for k in range(5): z = -.52 + k * .09; box(g, 'frame', -.33, .13, .412, .424, z, z + .012, 'yzZ')
for k in range(4): z = -.50 + k * .1; box(g, 'frame', .19, .37, .408, .414, z, z + .035, 'y')
for x in (-.34, .30): box(g, 'metal', x, x + .04, 0, .44, -.66, -.62, 'xXyzZ'); box(g, 'metal', x, x + .04, 0, .04, -.95, -.62, 'xXy')
box(g, 'frame', .36, .385, .02, .05, -1.7, -.5, 'xXy'); finish(g)

# 消防梯：一层平台、栏杆和斜梯，层高 3.3 米，逐层叠放
g = Group('escape', False); W, D = 1.5, 1.05
for k in range(9): x = -W + 2 * W * k / 8; box(g, 'metal', x - .02, x + .02, .02, D, -.05, 0, 'xXzZ')
for d in (.03, .36, .70, D - .03): box(g, 'metal', -W, W, d - .025, d + .025, -.09, 0, 'yYzZ')
for z in (.5, .98):
    box(g, 'metal', -W, W, D - .03, D, z, z + .035, 'yYzZ')
    for s in (-W, W - .03): box(g, 'metal', s, s + .03, 0, D, z, z + .035, 'xXzZ')
for k in range(13): x = -W + 2 * W * k / 12; box(g, 'metal', x - .01, x + .01, D - .025, D - .005, 0, .98, 'xXyY')
for s in (-W, W - .02):
    for k in range(4): d = .08 + k * .26; box(g, 'metal', s, s + .02, d, d + .02, 0, .98, 'xXyY')
# 斜梯：从左下到右上，两根斜梁加踏板
P, Q = (-1.05, 0.), (.95, 3.24)
for d in (.42, .92):
    q = [(P[0], -d, P[1]), (P[0] + .13, -d, P[1]), (Q[0] + .13, -d, Q[1]), (Q[0], -d, Q[1])]; g.quad('metal', q); g.quad('metal', q[::-1])
for k in range(1, 12): t = k / 12; x = P[0] + (Q[0] - P[0]) * t; z = P[1] + (Q[1] - P[1]) * t; box(g, 'metal', x, x + .2, .42, .92, z, z + .02, 'xXzZ')
q = [(P[0], -.95, .95), (P[0] + .04, -.95, .95), (Q[0] + .04, -.95, 4.1), (Q[0], -.95, 4.1)]; g.quad('metal', q); g.quad('metal', q[::-1])
for x in (-W + .05, W - .09): box(g, 'metal', x, x + .04, 0, .05, -.7, 0, 'xXy')
finish(g)

# 落水管：高 1 米，按楼高拉伸；箍件单独成一个零件，避免被拉长
g = Group('pipe', False); r, m = .065, 7
for k in range(m):
    a, b = math.tau * k / m, math.tau * (k + 1) / m; p = lambda t, z: (r * math.cos(t), -.12 - r * math.sin(t), z)
    g.quad('shutter', [p(a, 0), p(b, 0), p(b, 1), p(a, 1)][::-1]); g.quad('shutter', [p(a, 0), p(b, 0), p(b, 1), p(a, 1)])
finish(g)

# 架空电线：跨度 1 米、垂度 1 米的两根线，按灯距拉伸
g = Group('cable', False); n = 10
for y, low in ((0, 1.), (.22, .78)):
    h = lambda t: -4 * t * (1 - t) * low
    for k in range(n):
        a, b = k / n, (k + 1) / n
        for q in ([(a - .5, y, h(a) - .012), (b - .5, y, h(b) - .012), (b - .5, y, h(b) + .012), (a - .5, y, h(a) + .012)], [(a - .5, y - .012, h(a)), (b - .5, y - .012, h(b)), (b - .5, y + .012, h(b)), (a - .5, y + .012, h(a))]):
            g.quad('panel', q); g.quad('panel', q[::-1])
finish(g)

for o in DONE: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'wear.glb'), use_selection=True, export_format='GLB', export_yup=True, export_animations=False, export_normals=True)
print('做旧零件', {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in DONE}, os.path.getsize(os.path.join(OUT, 'wear.glb')) // 1024, 'KB')
