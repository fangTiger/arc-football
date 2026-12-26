# 整理街景贴图和道具：墙面贴图拼成竖条（网页端读成贴图数组），道具减面、缩图。
# 用法：Blender -b --factory-startup -P assets.py -- 素材目录 输出目录
import bpy, sys, os
import numpy as np
SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]; os.makedirs(OUT, exist_ok=True); bpy.ops.wm.read_factory_settings(use_empty=True)
def load(name, kind, size):
    im = bpy.data.images.load(os.path.join(SRC, name, kind + '.jpg')); im.colorspace_settings.name = 'Non-Color'; im.scale(size, size)
    a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(size, size, 4)
def save(a, name, q=82):
    h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=False); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(a.ravel()); im.filepath_raw = os.path.join(OUT, name); im.file_format = 'WEBP'; im.save(quality=q); print(name, w, h, os.path.getsize(im.filepath_raw) // 1024, 'KB')
# 顺序与 placement.js 的 WALLS 一致；像素自下而上，倒序拼接后第 0 层在图片最上方
WALLS = ['brick_wall_006', 'white_sandstone_bricks_03', 'brushed_concrete', 'exterior_wall_cladding', 'rectangular_facade_tiles']
for kind in ('diff', 'nor'): save(np.concatenate([load(n, kind, 1024) for n in WALLS][::-1]), f'wall-{kind}.webp')
for kind in ('diff', 'nor'): save(load('brick_pavement_02', kind, 1024), f'pave-{kind}.webp')

def bring(path):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); new = [o for o in bpy.data.objects if o not in before]; ms = [o for o in new if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    if len(ms) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for e in new:
        try: e.name != o.name and bpy.data.objects.remove(e)
        except ReferenceError: pass
    return o
def reduce(o, count):
    m = o.modifiers.new('减面', 'DECIMATE'); n = sum(len(p.vertices) - 2 for p in o.data.polygons); m.ratio = min(1, count / n); bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier=m.name); print(o.name, n, '→', sum(len(p.vertices) - 2 for p in o.data.polygons), [round(v, 2) for v in o.dimensions])
def ground(o):
    c = np.array([v.co[:] for v in o.data.vertices]); lo, hi = c.min(0), c.max(0); d = [-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]]
    for v in o.data.vertices: v.co.x += d[0]; v.co.y += d[1]; v.co.z += d[2]
def first(o):  # 有的素材并排放了两种款式，只留第一件
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data); xs = [v.co.x for v in bm.verts]; mid = (min(xs) + max(xs)) / 2
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.x > mid], context='VERTS'); bm.to_mesh(o.data); bm.free()
def glb(name):
    root = os.path.join(SRC, name); return next(os.path.join(root, f) for f in sorted(os.listdir(root)) if f.endswith(('.gltf', '.glb')))
keep = []
for name, src, count in (('hydrant', 'fire_hydrant', 900), ('bin', 'metal_trash_can', 900), ('bench', 'painted_wooden_bench', 630)):
    o = bring(glb(src)); o.name = o.data.name = name; name != 'bench' and first(o); reduce(o, count); ground(o); keep.append(o)
for im in bpy.data.images:
    if im.size[0] > 512 and im.users: im.scale(512, 512)
bpy.ops.object.select_all(action='DESELECT')
for o in keep: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'props.glb'), use_selection=True, export_format='GLB', export_yup=True, export_animations=False, export_image_format='WEBP', export_image_quality=80)
print('props.glb', os.path.getsize(os.path.join(OUT, 'props.glb')) // 1024, 'KB')
