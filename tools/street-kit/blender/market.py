# 夜市外景：布篷摊位、钢桁架牌楼和广场灯光，全部用 Cycles 烘焙。
# 用法：Blender -b --factory-startup -P market.py -- 灯箱字.png 输出目录 [采样数] [贴图边长]
# 输出 market.bin / market.json（网格与布局）、market-stalls.webp、market-gate.webp（带颜色的烘焙）、market-ground.webp（广场光照）
import json
import math
import os
import random
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from market_kit import M, Part, lamp, material  # noqa: E402
import market_stalls as stalls  # noqa: E402

SIGNS, OUT, *REST = sys.argv[sys.argv.index('--') + 1:]
SAMPLES, RES = int(REST[0]) if REST else 96, int(REST[1]) if len(REST) > 1 else 2048
SCALE, GROUND = 3., 2.      # 贴图里的 1 对应的亮度
AISLE, GATE_Z, SPAN = -4.2, 38., 20.5   # 门前通道中线、牌楼位置、牌楼半跨（场地坐标，z 朝前）
AREA = (-53.2, 53.2, -38., 58.6)        # 广场铺地：左、右、后、前
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
stalls.palette(SIGNS)
material('beam', '#b4513a', '#8a3524', scale=7)
material('plinth', '#8d857b', '#6a635b', scale=3)
material('panel', '#241a1d', '#171013', scale=5)
material('paper', '#c4160c', '#b4120a', cloth=.55, scale=2)
material('gold', '#c08a3a', '#7d5520', scale=9)
material('warm', '#ffc98a', emit=9)
material('ground', '#cccccc', '#cccccc')


def gate(at):
    """牌楼：两座格构钢塔托起一道桁架，中间留出招牌底板。原点在通道中线的地面。"""
    p = Part('牌楼', at)
    for side in (-1, 1):
        x = side * SPAN
        p.box('plinth', x - 1.7, x + 1.7, -1.7, 1.7, 0, 1.15, 'd'); p.box('plinth', x - 1.45, x + 1.45, -1.45, 1.45, 1.15, 1.45, 'd')
        for dx in (-1, 1):
            for dy in (-1, 1):
                p.box('beam', x + dx - .13, x + dx + .13, dy - .13, dy + .13, 1.45, 17.2, 'd')
        for k in range(7):
            z0, z1 = 1.7 + k * 2.15, 1.7 + (k + 1) * 2.15
            for a, b in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
                p.tube('beam', (x + a[0], a[1], z0), (x + b[0], b[1], z1), .065, 4); p.tube('beam', (x + b[0], b[1], z0), (x + a[0], a[1], z1), .065, 4)
                p.tube('beam', (x + a[0], a[1], z1), (x + b[0], b[1], z1), .08, 4)
        p.box('warm', x - .05, x + .05, -1.22, -1.14, 1.9, 16.6)          # 塔身正面的竖灯
        p.box('beam', x - 1.4, x + 1.4, -1.4, 1.4, 17.2, 17.45); p.lathe('gold', x, 0, [(.5, 17.45), (.55, 17.7), (.2, 18.), (.26, 18.3), (0, 18.9)], 12)
        lamp(at[0] + x, at[1] - 3.4, 1.2, 5200, '#ffb882', .25, 'SPOT', (at[0] + x, at[1], 11), 60)
        lamp(at[0] + x, at[1], 2.2, 900, '#ff9a62', .3)
        lamp(at[0] + x, at[1], 9.5, 700, '#ff9a62', .3)
    # 桁架
    for z in (11.4, 16.6):
        for y in (-1, 1):
            p.box('beam', -SPAN + 1, SPAN - 1, y - .15, y + .15, z - .15, z + .15)
    n = 18
    for k in range(n + 1):
        x = -SPAN + 1 + (2 * SPAN - 2) * k / n
        for z in (11.4, 16.6):
            p.tube('beam', (x, -1, z), (x, 1, z), .07, 4)
        for y in (-1, 1):
            p.tube('beam', (x, y, 11.4), (x, y, 16.6), .08, 4)
            if k < n:
                w = (2 * SPAN - 2) / n
                p.tube('beam', (x, y, 11.4 if k % 2 else 16.6), (x + w, y, 16.6 if k % 2 else 11.4), .065, 4)
    # 招牌底板和灯管边框
    p.box('panel', -12.6, 12.6, -1.62, -1.3, 11.05, 16.95)
    for z in (11.25, 16.75):
        p.tube('tube', (-12.4, -1.7, z), (12.4, -1.7, z), .055, 6)
    for x in (-12.4, 12.4):
        p.tube('tube', (x, -1.7, 11.25), (x, -1.7, 16.75), .055, 6)
    p.box('warm', -SPAN + 1.2, SPAN - 1.2, -1.2, -1.12, 11.02, 11.1)
    lamp(at[0], at[1] - 4, 13.8, 900, '#ff8fb8', 2.5)
    for k in range(6):
        lamp(at[0] - 16 + k * 6.4, at[1] - 3.2, 10.2, 1500, '#ffc08a', .3, 'SPOT', (at[0] - 16 + k * 6.4, at[1], 15), 95)
    for k in range(5):
        lamp(at[0] - 15 + k * 7.5, at[1], 10.7, 420, '#ffb76e', .4)
    # 下弦挂一排灯笼
    for k in range(10):
        x = -17.1 + k * 3.8
        p.tube('dark', (x, 0, 10.4), (x, 0, 11.3), .02, 4)
        p.lathe('gold', x, 0, [(.18, 10.32), (.2, 10.42), (0, 10.44)], 10)
        p.lathe('paper', x, 0, [(.2, 9.2), (.42, 9.3), (.57, 9.5), (.63, 9.76), (.57, 10.02), (.42, 10.22), (.2, 10.32)], 22)
        p.lathe('gold', x, 0, [(.0, 9.08), (.18, 9.1), (.2, 9.2)], 10)
        p.tube('red2', (x, 0, 8.5), (x, 0, 9.1), .05, 5, .03)
        lamp(at[0] + x, at[1], 9.76, 80, '#ff7440', .1)
    return p


def device():
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'METAL'
    c = scene.cycles
    c.device, c.samples, c.use_denoising, c.sample_clamp_indirect, c.max_bounces = 'GPU', SAMPLES, False, 5, 6
    world = bpy.data.worlds.new('夜空'); scene.world = world; world.use_nodes = True
    back = world.node_tree.nodes['Background']
    back.inputs[0].default_value, back.inputs[1].default_value = (.10, .12, .22, 1), .6
    scene.render.bake.margin, scene.render.bake.margin_type = 3, 'EXTEND'


def pick(*objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[-1]


def target(o, image):
    for slot in o.material_slots:
        nodes = slot.material.node_tree.nodes
        node = nodes.get('烘焙') or nodes.new('ShaderNodeTexImage')
        node.name, node.image = '烘焙', image
        nodes.active = node


enc = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.power(np.maximum(v, 1e-8), 1 / 2.4) - .055)


def save(image, name, scale, blur=0):
    w, h = image.size
    a = np.empty(w * h * 4, np.float32); image.pixels.foreach_get(a); a = a.reshape(h, w, 4)
    for _ in range(blur):
        a = (a + np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 5
    lit = a[..., :3][a[..., :3].sum(-1) > 1e-4]
    print(name, '亮度 中位', round(float(np.median(lit)), 3), '九成', round(float(np.percentile(lit, 90)), 2), '高位', round(float(np.percentile(lit, 99)), 2))
    a[..., :3], a[..., 3] = enc(np.clip(a[..., :3] / scale, 0, 1)), 1
    made = bpy.data.images.new(name, w, h, alpha=False); made.colorspace_settings.name = 'Non-Color'
    made.pixels.foreach_set(a.ravel()); made.filepath_raw = os.path.join(OUT, name + '.webp'); made.file_format = 'WEBP'; made.save(quality=88)


def unwrap(o):
    o.data.uv_layers.new(name='Light'); o.data.uv_layers.active = o.data.uv_layers['Light']
    pick(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=.0022, area_weight=.2, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')


def blank(name, w, h):
    image = bpy.data.images.new(name, w, h, float_buffer=True, alpha=False); image.colorspace_settings.name = 'Non-Color'
    return image


FULL = {'EMIT', 'DIRECT', 'INDIRECT', 'COLOR', 'DIFFUSE', 'TRANSMISSION'}
blob, info = bytearray(), dict(scale=SCALE, ground=dict(area=AREA, scale=GROUND), models={})


def export(o, name, origin, tag=None):
    """每个顶点 12 字节：位置 3×int16（2 毫米）、补齐、贴图坐标 2×uint16；法线用不到。坐标换成网页端的 y 向上、z 朝前。"""
    me = o.data; me.calc_loop_triangles(); n = len(me.loop_triangles)
    loops, faces = np.empty(n * 3, np.int32), np.empty(n, np.int32)
    me.loop_triangles.foreach_get('loops', loops); me.loop_triangles.foreach_get('polygon_index', faces)
    tags = np.empty(len(me.polygons), np.int32); me.attributes['tag'].data.foreach_get('value', tags)
    if tag is not None: loops = loops.reshape(-1, 3)[tags[faces] == tag].ravel()
    index, co, uv = np.empty(len(me.loops), np.int32), np.empty(len(me.vertices) * 3, np.float32), np.empty(len(me.loops) * 2, np.float32)
    me.loops.foreach_get('vertex_index', index); me.vertices.foreach_get('co', co); me.uv_layers['Light'].data.foreach_get('uv', uv)
    world = co.reshape(-1, 3)[index[loops]] + np.array(o.location) - np.array(origin)
    v = np.zeros(len(loops), dtype=[('p', '<i2', 3), ('pad', '<i2'), ('uv', '<u2', 2)])
    v['p'] = np.round(np.stack([world[:, 0], world[:, 2], -world[:, 1]], 1) * 500); v['uv'] = np.round(np.clip(uv.reshape(-1, 2)[loops], 0, 1) * 65535)
    flat, order = np.unique(v, return_inverse=True)
    spot = len(blob); blob.extend(flat.tobytes()); at = len(blob); blob.extend(order.astype('<u2').tobytes()); blob.extend(b'\0' * (-len(blob) % 4))
    info['models'][name] = dict(at=spot, vertices=len(flat), index=at, indices=len(order)); print(name, len(order) // 3, '个三角面')


exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'market_bake.py')).read())
