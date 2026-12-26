"""户外件：湿地面、水面、临街楼、车、树影。"""
import math, os, random
import bpy
import numpy as np
from mathutils import Matrix
from stage import P, srgb, TURN

ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets')
PAINT = ((.30, .012, .016), (.55, .54, .5), (.012, .02, .05), (.16, .17, .18), (.34, .34, .35), (.05, .075, .06))


def wet(s, name, tex, color, scale=2.4, tint=.6, puddle=.5, dry=.55, bump=1.6):
    """雨后地面：低洼处积水发亮，其余仍是粗糙的石材或沥青。puddle 越大积水越多。"""
    if name in s.made: return s.made[name]
    m = s.mat(name, color, tex=tex, scale=scale, tint=tint, bump=bump); n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']
    g = n.new('ShaderNodeNewGeometry'); t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = .16; t.inputs['Detail'].default_value = 9; t.inputs['Roughness'].default_value = .62; l.new(g.outputs['Position'], t.inputs['Vector'])
    r = n.new('ShaderNodeMapRange'); r.inputs[1].default_value = 1 - puddle - .02; r.inputs[2].default_value = 1 - puddle + .17; r.inputs[3].default_value = dry; r.inputs[4].default_value = .06; l.new(t.outputs[0], r.inputs[0]); l.new(r.outputs[0], b.inputs['Roughness'])
    bump_ = next(x for x in n if x.type == 'BUMP'); k = n.new('ShaderNodeMapRange'); k.inputs[1].default_value, k.inputs[2].default_value, k.inputs[3].default_value, k.inputs[4].default_value = r.inputs[1].default_value, r.inputs[2].default_value, .25 * bump, .01; l.new(t.outputs[0], k.inputs[0]); l.new(k.outputs[0], bump_.inputs['Strength']); return m


def room(s, name, color, power, grain=.9):
    """亮灯的窗：屋里有明有暗，上亮下暗，不是一块平光。"""
    if name in s.made: return s.made[name]
    m = s.glow(name, color, power); n, l = m.node_tree.nodes, m.node_tree.links; e = next(x for x in n if x.type == 'EMISSION'); g = n.new('ShaderNodeNewGeometry')
    def noise(stretch, scale, detail, low, high, out_low, out_high):
        at = n.new('ShaderNodeMapping'); at.inputs['Scale'].default_value = stretch; l.new(g.outputs['Position'], at.inputs[0]); q = n.new('ShaderNodeTexNoise'); q.inputs['Scale'].default_value = scale; q.inputs['Detail'].default_value = detail; l.new(at.outputs[0], q.inputs['Vector'])
        k = n.new('ShaderNodeMapRange'); k.interpolation_type = 'SMOOTHSTEP'; l.new(q.outputs[0], k.inputs[0])
        for slot, value in zip((1, 2, 3, 4), (low, high, out_low, out_high)): k.inputs[slot].default_value = value
        return k.outputs[0]
    def times(a, b):
        q = n.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; l.new(a, q.inputs[0])
        if hasattr(b, 'links'): l.new(b, q.inputs[1])
        else: q.inputs[1].default_value = b
        return q.outputs[0]
    # 大块柔和明暗是屋里的灯和家具，细竖纹是窗帘褶皱，每扇窗另有自己的亮度
    depth, fold = noise((grain, grain, grain * 1.5), .42, .5, .32, .68, .42, 1.1), noise((1, 1, .04), 7, 1, .3, .7, .72, 1.08)
    own = n.new('ShaderNodeMapRange'); l.new(g.outputs['Random Per Island'], own.inputs[0]); own.inputs[3].default_value, own.inputs[4].default_value = .35, 1.25
    l.new(times(times(times(depth, fold), own.outputs[0]), power), e.inputs[1]); return m


def pave(s, name='人行道', color='#6b6964', size=(1.2, .8)):
    """雨后的大块铺装。"""
    return s.tiles(name, 'brushed_concrete', size, color, .7, .3, 3.2, .014, .14, '#1c1b19')


def water(s, x, y, z, w, d, color='#050b12', wave=1, where=None):
    m = s.made.get('水面') or bpy.data.materials.new('水面')
    if '水面' not in s.made:
        s.made['水面'] = m; m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; b.inputs['Base Color'].default_value = srgb(color); b.inputs['Roughness'].default_value = .05; b.inputs['IOR'].default_value = 1.33
        g = n.new('ShaderNodeNewGeometry'); at = n.new('ShaderNodeMapping'); at.inputs['Scale'].default_value = (.55, .22, 1); l.new(g.outputs['Position'], at.inputs[0]); t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 1; t.inputs['Detail'].default_value = 6; l.new(at.outputs[0], t.inputs['Vector']); h = n.new('ShaderNodeBump'); h.inputs['Strength'].default_value = .5 * wave; h.inputs['Distance'].default_value = .35; l.new(t.outputs[0], h.inputs['Height']); l.new(h.outputs[0], b.inputs['Normal'])
    return s.box(m, x, y - .1, z, w, .2, d, bevel=0, **({'where': where} if where else {}))


def block(s, x, z, w, h, d, wall, lit=.45, ground=0, seed=0, storey=3.3, bay=2.3, trim=None, shop=False, yaw=0, glow=1):
    """临街楼：真窗洞、窗框、窗台与檐口，随机亮灯。正面朝 +z，两侧也开窗。"""
    r = random.Random(seed); trim = trim or s.mat('楼石线', '#6f6a62', tex='painted_plaster_wall', scale=2, tint=.8); frame = s.mat('窗框', '#191c20', .45, .4); dark = s.mat('暗窗', '#04070b', .05); lamps = [room(s, '灯窗' + c + (str(glow) if glow != 1 else ''), c, p * glow) for c, p in (('#ffc37a', 1.6), ('#ffd9a4', 1.1), ('#cfe2f2', .8), ('#ff9f58', .7))]
    s.box(wall, x, ground + h / 2, z, w, h, d, yaw=yaw, bevel=0); c, q = math.cos(yaw), math.sin(yaw); at = lambda u, y, v, uw, uh, ud: (x + u * c + v * q, y, z - u * q + v * c, uw, uh, ud); solid, sill, panes = [], [], {}
    rows = int((h - 1.2 - (3.6 if shop else 0)) / storey)
    for side, (span, off, turn) in enumerate(((w, d / 2, 0), (d, w / 2, 1), (d, w / 2, -1))):
        cols = max(1, int((span - .6) / bay)); gap = span / cols
        for i in range(cols):
            for j in range(rows):
                u = -span / 2 + gap * (i + .5); y = ground + (3.6 if shop else .4) + storey * (j + .55); ww, wh = gap * .56, storey * .56
                def put(du, dy, out, bw, bh, bd): return at(u + du, y + dy, off + out, bw, bh, bd) if not turn else at(turn * (off + out), y + dy, u + du, bd, bh, bw)
                panes.setdefault(r.randrange(4) if r.random() < lit else -1, []).append(put(0, 0, .02, ww, wh, .04)); solid += [put(-ww / 2, 0, .06, .09, wh + .1, .12), put(ww / 2, 0, .06, .09, wh + .1, .12), put(0, wh / 2, .06, ww + .1, .09, .12), put(0, 0, .05, .06, wh, .08), put(0, wh * .12, .05, ww, .05, .08)]; sill += [put(0, -wh / 2 - .06, .1, ww + .28, .12, .24), put(0, wh / 2 + .12, .06, ww + .24, .16, .14)]
    for k, p in panes.items(): s.boxes(dark if k < 0 else lamps[k], p, yaw)
    s.boxes(frame, solid, yaw); s.boxes(trim, sill, yaw); s.boxes(trim, [at(0, ground + h + .1, 0, w + .5, .28, d + .5), at(0, ground + h - .35, 0, w + .22, .14, d + .22), at(0, ground + (3.5 if shop else .3), 0, w + .16, .22 if shop else .6, d + .16)], yaw)


def car(s, kind='sedan', paint=0):
    """街景同款车模，车头朝 +z。返回模板，用 s.place() 摆放。"""
    name = '车' + kind
    if name not in s.made:
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS, 'street', 'cars.glb')); new = [o for o in bpy.data.objects if o not in before]; m = bpy.data.images
        for o in new:
            if o.type == 'MESH': s.made['车' + o.name.split('.')[0]] = o
            for c in o.users_collection: c.objects.unlink(o)
        s.made['车图'] = [s.image(os.path.join(ASSETS, 'street', f), k) for f, k in (('cars.webp', True), ('cars-mask.webp', False))]
    source = s.made[name]; key = f'车漆{paint}'
    if key not in s.made:
        m = s.made[key] = bpy.data.materials.new(key); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; skin, mask = (n.new('ShaderNodeTexImage') for _ in range(2)); skin.image, mask.image = s.made['车图']; part = n.new('ShaderNodeSeparateColor'); l.new(mask.outputs[0], part.inputs[0]); grey = n.new('ShaderNodeRGBToBW'); l.new(skin.outputs[0], grey.inputs[0])
        def mix(f, a, c):
            q = n.new('ShaderNodeMix'); q.data_type = 'RGBA'; l.new(f, q.inputs[0])
            for i, v in ((6, a), (7, c)): l.new(v, q.inputs[i]) if hasattr(v, 'links') else setattr(q.inputs[i], 'default_value', v)
            return q.outputs[2]
        k = n.new('ShaderNodeMapRange'); k.inputs[3].default_value, k.inputs[4].default_value = .25, 1.1; l.new(grey.outputs[0], k.inputs[0]); body = n.new('ShaderNodeVectorMath'); body.operation = 'SCALE'; body.inputs[0].default_value = PAINT[paint]; l.new(k.outputs[0], body.inputs['Scale'])
        l.new(mix(part.outputs[1], mix(part.outputs[0], skin.outputs[0], body.outputs[0]), (.006, .008, .01, 1)), b.inputs['Base Color']); g = n.new('ShaderNodeRGBToBW'); l.new(mix(part.outputs[1], mix(part.outputs[0], (.6, .6, .6, 1), (.2, .2, .2, 1)), (.04, .04, .04, 1)), g.inputs[0]); l.new(g.outputs[0], b.inputs['Roughness']); l.new(part.outputs[0], b.inputs['Coat Weight'])
    o = bpy.data.objects.new(name, source.data.copy()); o.data.transform(source.matrix_world); o.data.materials.clear(); o.data.materials.append(s.made[key]); return o


def shade_trees(s, height, at):
    """树由页面实时绘制，这里只投影子，不进画面。"""
    if '树0' not in s.made:
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS, 'venue', 'trees.glb')); new = [o for o in bpy.data.objects if o not in before]; leaf = s.mat('叶影', '#4d5a35', .8); n, l = leaf.node_tree.nodes, leaf.node_tree.links; t = n.new('ShaderNodeTexImage'); t.image = s.image(os.path.join(ASSETS, 'street', 'leaf.png')); l.new(t.outputs[1], n['Principled BSDF'].inputs['Alpha'])
        for o in new:
            for c in o.users_collection: c.objects.unlink(o)
            if o.type != 'MESH': continue
            for i, m in enumerate(o.data.materials):
                if m and m.name.startswith('leaf'): o.data.materials[i] = leaf
        s.made['树0'] = [o for o in new if o.type == 'MESH']
    for i, (x, z, *y) in enumerate(at):
        for t in s.made['树0']:
            root = t; tag = ''
            while root: tag += root.name; root = root.parent
            if f'tree_{i % 2}' not in tag: continue
            o = bpy.data.objects.new('树影', t.data); k = height * (.92 + i % 3 * .08); o.matrix_world = Matrix.Translation(P(x, y[0] if y else 0, z)) @ Matrix.Rotation(i * 2.4 + i % 2, 4, 'Z') @ Matrix.Scale(k, 4) @ t.matrix_world; o.visible_camera = False; s.extra.objects.link(o)
