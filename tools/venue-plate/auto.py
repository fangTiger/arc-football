"""通用搭建：按颜色、金属度和尺寸给场所的静态几何选真实材质，发光件变成真灯。场所脚本先处理要重做的件，其余交给这里。"""
import colorsys, math
import numpy as np
import bpy
from stage import P

lum = lambda c: .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
hexof = lambda c: '%02x%02x%02x' % tuple(round(255 * min(1, max(0, v * 12.92 if v <= .0031308 else 1.055 * v ** (1 / 2.4) - .055))) for v in c[:3])


def material(s, item, colour, size):
    """按外观挑材质。look['paint'] 可按颜色指定：{'原色': 材质}。"""
    code = hexof(colour); near = lambda c: max(abs(int(c[i:i + 2], 16) - int(code[i:i + 2], 16)) for i in (0, 2, 4)); paint = s.look.get('paint', {}); best = min(paint, key=near, default=None); chosen = paint[best] if best and near(best) <= 3 else None
    if chosen: return chosen(s) if callable(chosen) else chosen
    # 原颜色按假自发光调得很暗，真实光照下提亮一些
    colour = [min(.8, v * 1.5 + .012) for v in colour[:3]]
    m = item['mat']; h, l, sat = colorsys.rgb_to_hls(*(int(code[i:i + 2], 16) / 255 for i in (0, 2, 4))); hue = h * 360; metal = m.get('metalness') or 0; big = sorted(size)[1] > 2.2
    if metal >= .22:
        if 18 < hue < 62 and sat > .18: return s.mat('黄铜' + code, colour, .24, 1, brushed=not big)
        return s.mat('金属' + code, colour, .36, .85, brushed=True)
    if 8 < hue < 42 and sat > .16 and l < .62:
        return s.mat('木' + code, colour, tex='american_walnut_veneer' if l < .42 else 'oak_veneer_01', scale=1.5, tint=.75, rough_mul=.8, turn=math.pi / 2 if size[1] < max(size[0], size[2]) else 0)
    if big and l > .1: return s.mat('墙' + code, colour, tex='painted_plaster_wall', scale=2.6, tint=.92)
    if sat > .3: return s.mat('漆' + code, colour, .34, 0, coat=.3)
    return s.mat('面' + code, colour, .5, 0)


def shades(item, colour):
    """实例颜色相近的归为一组：[(颜色, 矩阵列表)...]。"""
    tints = item['mesh']['tints']
    if not tints or not item['mesh']['instances']: return [(colour, item['mats'])]
    groups = {}
    for k, q in enumerate(item['mats']): groups.setdefault(tuple(round(math.sqrt(colour[j] * tints[k * 3 + j]) * 14) for j in range(3)), []).append((q, [colour[j] * tints[k * 3 + j] for j in range(3)]))
    return [(np.mean([c for _, c in g], 0).tolist(), [q for q, _ in g]) for g in groups.values()]


def dress(s, skip=(), city=True, glow=7):
    """处理场所脚本没有碰过的全部网格。"""
    for item in s.items():
        if item['key'] in s.hidden or item['i'] in skip or not item['shown'] or item['people'] or not len(item['mats']): continue
        m, size = item['mat'], item['hi'] - item['lo']; colour = m.get('color') or [1, 1, 1]
        if m.get('additive') or m['type'] in ('ShaderMaterial', 'RawShaderMaterial'): continue
        if item['map']:
            flat = size[1] < .02
            if item['clear'] and item['basic']:  # 假光斑和假光晕
                if not item['moved']: s.hide(item)
                continue
            if city and item['basic'] and max(size) > 28 and not item['mesh']['instances'] and not item['moved']: s.hide(item); continue  # 贴图夜景改用程序夜城，成串的灯笼不算
            if item['basic']:
                for c, mats in shades(item, colour): s.add(s.mesh({**item, 'mats': mats}), s.picture('图' + item['map'] + hexof(c), item['map'], 1.2, tint=c), 0, s.extra, smooth=False)
                continue
            if item['moved'] or item['localized']: continue  # 随语言切换的字也留给页面
            s.hide(item)
            for c, mats in shades(item, colour):
                mat = s.picture('面' + item['map'] + str(m.get('roughness')) + hexof(c), item['map'], lit=False, tint=c); mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = min(.6, (m.get('roughness') or .6) * .8); s.add(s.mesh({**item, 'mats': mats}), mat, 0)
            continue
        if item['moved']: continue
        if item['clear'] and (m.get('opacity') or 1) < .75:
            s.hide(item)
            if item['type'] != 'PlaneGeometry' or not size[1] < .02: s.add(s.mesh(item), s.glass(), 0)['clear'] = 1
            continue
        if item['basic'] and lum(colour) > .12:
            s.hide(item)
            for c, mats in shades(item, colour): s.add(s.mesh({**item, 'mats': mats}), s.glow('灯' + hexof(c), [min(1, v) for v in c], glow), 0)
            continue
        if item['mesh']['tints'] and item['mesh']['instances']:
            s.hide(item)
            for c, mats in shades(item, colour): s.add(s.mesh({**item, 'mats': mats}), material(s, item, [max(v, .012) for v in c], size), s.look['bevel'] * .5)
            continue
        geometry = s.geo[item['mesh']['geometry']]; mat = material(s, item, colour, size)
        if m.get('vertexColors') and geometry['color']: mat = painted(s, item, colour)
        o = s.bring(item, mat)
        if m.get('vertexColors') and geometry['color']:
            q = geometry['color']; c = np.array(q['data'], np.float32).reshape(-1, q['size'])[:, :3]; c = np.tile(c, (len(item['mats']), 1)); o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.c_[c, np.ones(len(c), np.float32)].astype(np.float32).ravel())


def painted(s, item, colour):
    name = '顶点色' + hexof(colour)
    if name in s.made: return s.made[name]
    m = s.mat(name, colour, item['mat'].get('roughness') or .6); n, l = m.node_tree.nodes, m.node_tree.links; a = n.new('ShaderNodeAttribute'); a.attribute_name = 'Col'; k = n.new('ShaderNodeVectorMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = colour[:3]; l.new(a.outputs['Color'], k.inputs[0]); l.new(k.outputs[0], n['Principled BSDF'].inputs['Base Color']); return m


def bounds(s):
    items = [i for i in s.items() if i['shown'] and not i['people'] and not i['basic'] and max(i['hi'] - i['lo']) < 80]; return np.min([i['lo'] for i in items], 0), np.max([i['hi'] for i in items], 0)


def fill(s, level=1, colour='#ffe6c8', height=None):
    """屋顶下一层均匀的柔光，按面积定功率，保证没有死黑。"""
    lo, hi = bounds(s); q = s.data['cameras'][0]['matrix']; x, z = (lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2; y = height or hi[1] * .9
    w, d = min(40, hi[0] - lo[0]) * .8, min(40, hi[2] - lo[2]) * .8; s.area((x, y, z), (x, 0, z), (w, d), w * d * 9 * level, colour)
