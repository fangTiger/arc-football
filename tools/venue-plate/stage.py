"""把导出的场所搬进 Blender：几何、材质、灯光、机位，以及出图和导出投射几何。

坐标约定：场所用 y 朝上，Blender 用 z 朝上。各场所脚本里一律写场所坐标 (x, y, z)，由 P() 转换。
"""
import bpy, json, math, os
import numpy as np
from mathutils import Matrix, Vector

TURN = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
P = lambda x, y, z: Vector((x, -z, y))
srgb = lambda h: tuple((lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)(int(h.lstrip('#')[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1,)


def orbit(eye, target, yaw, lift=0):
    """拖动时镜头绕目标点转，返回两侧极限位置。"""
    d = [a - b for a, b in zip(eye, target)]; return [(target[0] + d[0] * math.cos(a) + d[2] * math.sin(a), eye[1] + h, target[2] - d[0] * math.sin(a) + d[2] * math.cos(a)) for a in (-yaw, -yaw / 2, yaw / 2, yaw) for h in ((-lift, lift) if lift and abs(a) == yaw else (0,))]


class Stage:
    def __init__(self, path, assets, look=None):
        self.data = json.load(open(path)); self.id = self.data['id']; self.assets = assets
        self.look = {'bevel': .018, 'glow': 6, 'key': .062, 'power': 1, **(look or {})}
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = bpy.context.scene
        self.geo = {g['id']: g for g in self.data['geometries']}; self.mats = {m['id']: m for m in self.data['materials']}
        self.maps = {t['id']: t for t in self.data['textures']}
        self.made, self.images, self.hidden = {}, {}, set()
        self.solid = self._bin('写入投射几何'); self.extra = self._bin('只参与照明与反射'); self.lamps = self._bin('灯'); self.far = self._bin('远景')
        self.world('#05070c', .02)

    def _bin(self, name):
        c = bpy.data.collections.new(name); self.scene.collection.children.link(c); return c

    # ---------- 材质 ----------
    def image(self, path, color=True):
        if path not in self.images:
            i = bpy.data.images.load(path); i.colorspace_settings.name = 'sRGB' if color else 'Non-Color'; self.images[path] = i
        return self.images[path]

    def mat(self, name, color='#888888', rough=.5, metal=0, tex=None, scale=1.5, tint=.0, bump=1, glow=None, power=0, coat=0, sheen=0, trans=0, ior=1.45, rough_mul=1, brushed=False, lift=1, turn=0):
        """通用材质。tex 为 Poly Haven 贴图名，按物体坐标盒式投影；tint 为改用 color 的比例，1 表示只保留纹理明暗。"""
        if name in self.made: return self.made[name]
        m = self.made[name] = bpy.data.materials.new(name); m.use_nodes = True
        n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']
        rgba = srgb(color) if isinstance(color, str) else tuple(color[:3]) + (1,)
        b.inputs['Base Color'].default_value = rgba; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
        b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .08; b.inputs['Sheen Weight'].default_value = sheen
        b.inputs['Transmission Weight'].default_value = trans; b.inputs['IOR'].default_value = ior
        if glow:
            b.inputs['Emission Color'].default_value = srgb(glow) if isinstance(glow, str) else tuple(glow[:3]) + (1,); b.inputs['Emission Strength'].default_value = power
        geo = n.new('ShaderNodeNewGeometry')
        if tex:
            folder = os.path.join(self.assets, tex); at = n.new('ShaderNodeMapping'); at.inputs['Scale'].default_value = (1 / scale,) * 3; at.inputs['Rotation'].default_value = (0, 0, turn); l.new(geo.outputs['Position'], at.inputs['Vector'])
            def layer(file, color):
                t = n.new('ShaderNodeTexImage'); t.image = self.image(os.path.join(folder, file), color); t.projection = 'BOX'; t.projection_blend = .15; l.new(at.outputs[0], t.inputs[0]); return t
            diff = layer('diff.jpg', True); hsv = n.new('ShaderNodeHueSaturation'); hsv.inputs['Saturation'].default_value = 1; hsv.inputs['Value'].default_value = lift; l.new(diff.outputs[0], hsv.inputs['Color'])
            out = hsv.outputs[0]
            if tint:
                # 去色后除以平均亮度再乘目标颜色，保留纹理的明暗起伏
                grey = n.new('ShaderNodeRGBToBW'); l.new(diff.outputs[0], grey.inputs[0]); mean = self.mean(os.path.join(folder, 'diff.jpg'))
                gain = n.new('ShaderNodeMath'); gain.operation = 'DIVIDE'; gain.inputs[1].default_value = mean; l.new(grey.outputs[0], gain.inputs[0])
                mul = n.new('ShaderNodeVectorMath'); mul.operation = 'SCALE'; mul.inputs[0].default_value = rgba[:3]; l.new(gain.outputs[0], mul.inputs['Scale'])
                mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs['Factor'].default_value = tint; l.new(out, mix.inputs[6]); l.new(mul.outputs[0], mix.inputs[7]); out = mix.outputs[2]
            l.new(out, b.inputs['Base Color'])
            if os.path.exists(os.path.join(folder, 'arm.jpg')):
                arm = layer('arm.jpg', False); split = n.new('ShaderNodeSeparateColor'); l.new(arm.outputs[0], split.inputs[0]); k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.use_clamp = True; k.inputs[1].default_value = rough_mul; l.new(split.outputs[1], k.inputs[0]); l.new(k.outputs[0], b.inputs['Roughness'])
            nor = layer('nor.jpg', False); bw = n.new('ShaderNodeRGBToBW'); l.new(diff.outputs[0], bw.inputs[0]); h = n.new('ShaderNodeBump'); h.inputs['Strength'].default_value = .25 * bump; h.inputs['Distance'].default_value = .02; l.new(bw.outputs[0], h.inputs['Height']); l.new(h.outputs[0], b.inputs['Normal']); n.remove(nor)
        else:
            # 纯色件也要有细微的粗糙度起伏，否则像塑料
            noise = n.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 3; noise.inputs['Detail'].default_value = 6; at = n.new('ShaderNodeMapping'); at.inputs['Scale'].default_value = (1, 1, 60) if brushed else (1, 1, 1); l.new(geo.outputs['Position'], at.inputs[0]); l.new(at.outputs[0], noise.inputs['Vector'])
            r = n.new('ShaderNodeMapRange'); r.inputs[3].default_value = max(.02, rough * .75); r.inputs[4].default_value = min(1, rough * 1.3); l.new(noise.outputs[0], r.inputs[0]); l.new(r.outputs[0], b.inputs['Roughness'])
        return m

    def mean(self, path):
        i = self.image(path)
        if 'mean' not in i:
            a = np.empty(len(i.pixels), np.float32); i.pixels.foreach_get(a); a = a.reshape(-1, 4)[::97, :3]; a = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4); i['mean'] = float((a @ [.2126, .7152, .0722]).mean())
        return i['mean']

    def tiles(self, name, tex, size=(1.5, 1.5), color='#50565a', tint=.5, rough=.16, scale=4, joint=.006, spread=.18, groove='#15181a', second=None, coat=0):
        """大块石材：每块错开纹理、明暗略有差别，留细缝。second 为棋盘格的另一种颜色。"""
        if name in self.made: return self.made[name]
        m = self.made[name] = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; b.inputs['Coat Weight'].default_value = coat
        def math_(op, a, b_=None):
            q = n.new('ShaderNodeMath'); q.operation = op
            for i, v in enumerate((a, b_)):
                if v is None: continue
                if hasattr(v, 'links'): l.new(v, q.inputs[i])
                else: q.inputs[i].default_value = v
            return q.outputs[0]
        geo = n.new('ShaderNodeNewGeometry'); part = n.new('ShaderNodeSeparateXYZ'); l.new(geo.outputs['Position'], part.inputs[0]); u, v = math_('DIVIDE', part.outputs[0], size[0]), math_('DIVIDE', part.outputs[1], size[1])
        cell = n.new('ShaderNodeCombineXYZ'); l.new(math_('FLOOR', u), cell.inputs[0]); l.new(math_('FLOOR', v), cell.inputs[1]); rnd = n.new('ShaderNodeTexWhiteNoise'); l.new(cell.outputs[0], rnd.inputs['Vector'])
        shift = n.new('ShaderNodeVectorMath'); shift.operation = 'SCALE'; shift.inputs['Scale'].default_value = 9; l.new(rnd.outputs['Color'], shift.inputs[0]); at = n.new('ShaderNodeVectorMath'); at.operation = 'MULTIPLY_ADD'; l.new(geo.outputs['Position'], at.inputs[0]); at.inputs[1].default_value = (1 / scale,) * 3; l.new(shift.outputs[0], at.inputs[2])
        path = os.path.join(self.assets, tex, 'diff.jpg'); t = n.new('ShaderNodeTexImage'); t.image = self.image(path); l.new(at.outputs[0], t.inputs[0])
        grey = n.new('ShaderNodeRGBToBW'); l.new(t.outputs[0], grey.inputs[0]); gain = math_('DIVIDE', grey.outputs[0], self.mean(path)); gain = math_('MULTIPLY', gain, math_('ADD', math_('MULTIPLY', rnd.outputs['Value'], spread * 2), 1 - spread))
        def paint(c): q = n.new('ShaderNodeVectorMath'); q.operation = 'SCALE'; q.inputs[0].default_value = srgb(c)[:3]; l.new(gain, q.inputs['Scale']); return q.outputs[0]
        def mix(f, a, b_):
            q = n.new('ShaderNodeMix'); q.data_type = 'RGBA'
            for k, v in ((0, f), (6, a), (7, b_)):
                if hasattr(v, 'links'): l.new(v, q.inputs[k])
                else: q.inputs[k].default_value = v
            return q.outputs[2]
        base = paint(color)
        if second: base = mix(math_('PINGPONG', math_('ADD', math_('FLOOR', u), math_('FLOOR', v)), 1), base, paint(second))
        base = mix(tint, t.outputs[0], base)
        edge = lambda q, w: math_('LESS_THAN', math_('PINGPONG', q, .5), joint / w / 2); line = math_('MAXIMUM', edge(u, size[0]), edge(v, size[1]))
        l.new(mix(line, base, srgb(groove)), b.inputs['Base Color'])
        wear = n.new('ShaderNodeTexNoise'); wear.inputs['Scale'].default_value = .7; wear.inputs['Detail'].default_value = 8; l.new(geo.outputs['Position'], wear.inputs['Vector'])
        r = math_('ADD', math_('MULTIPLY', wear.outputs[0], rough * .9), rough * .55); l.new(math_('MAXIMUM', r, math_('MULTIPLY', line, .6)), b.inputs['Roughness']); return m

    def city(self, centre=(0, 0, 0), near=340, far=1900, count=1200, seed=7, ground=-60, tall=230, power=1.0, gap=None, fine=.85, floor=True, haze=.75, lamps=.6, lots=None):
        """窗外的夜景城市：程序生成的楼群，窗格随机亮灯，远处融进雾里。只作背景，不导出几何。lots 可直接给出楼的位置 [(x, z, 宽, 深, 高, 转角)...]。"""
        import random; r = random.Random(seed); m = bpy.data.materials.new('夜城'); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
        def f(op, a, b=None, c=None):
            q = n.new('ShaderNodeMath'); q.operation = op
            for i, v in enumerate((a, b, c)):
                if v is None: continue
                if hasattr(v, 'links'): l.new(v, q.inputs[i])
                else: q.inputs[i].default_value = v
            return q.outputs[0]
        co = n.new('ShaderNodeTexCoord'); info = n.new('ShaderNodeObjectInfo'); p = n.new('ShaderNodeSeparateXYZ'); l.new(co.outputs['Object'], p.inputs[0]); nor = n.new('ShaderNodeSeparateXYZ'); l.new(co.outputs['Normal'], nor.inputs[0])
        side = f('GREATER_THAN', f('ABSOLUTE', nor.outputs[0]), .5); along = f('ADD', f('MULTIPLY', p.outputs[1], side), f('MULTIPLY', p.outputs[0], f('SUBTRACT', 1, side)))
        # 窗灯与页面里的夜窗一致：住宅窗小而暖、写字楼窗连成横带；按片区和住户两级成组亮灭，亮度相差很大，多数偏暗
        rand = info.outputs['Random']; office = f('GREATER_THAN', f('FRACT', f('MULTIPLY', rand, 7.31)), .55)
        pick = lambda a, b: f('ADD', a, f('MULTIPLY', office, b - a))
        u, v = f('DIVIDE', along, f('MULTIPLY', pick(2.6, 1.5), fine)), f('DIVIDE', p.outputs[2], f('MULTIPLY', pick(3.1, 4), fine))
        def noise(du, dv, salt):
            """按 du×dv 扇窗为一格取随机数，返回 [数值, 颜色]。"""
            c = n.new('ShaderNodeCombineXYZ'); l.new(f('FLOOR', f('DIVIDE', u, du)), c.inputs[0]); l.new(f('FLOOR', f('DIVIDE', v, dv)), c.inputs[1])
            l.new(f('ADD', f('MULTIPLY', rand, 977), f('ADD', salt, f('MULTIPLY', side, 31))), c.inputs[2]); q = n.new('ShaderNodeTexWhiteNoise'); l.new(c.outputs[0], q.inputs['Vector']); return q.outputs
        one, tenant, wing = noise(1, 1, 0), noise(pick(3, 9), 1, 5), noise(pick(9, 48), pick(7, 6), 9)
        swing = lambda q, power_: f('MULTIPLY', f('POWER', q['Value'], power_), power_ + 1)  # 平均值保持为 1
        lit = f('LESS_THAN', one['Value'], f('MULTIPLY', f('MULTIPLY', swing(tenant, 1.6), swing(wing, 1)), f('ADD', .10, f('MULTIPLY', rand, .16))))
        inside = lambda q, middle, half: f('LESS_THAN', f('ABSOLUTE', f('SUBTRACT', f('FRACT', q), middle)), half)
        pane = f('MULTIPLY', inside(u, .5, pick(.27, .45)), inside(v, pick(.53, .6), pick(.27, .3))); wall = f('LESS_THAN', f('ABSOLUTE', nor.outputs[2]), .5)
        split = n.new('ShaderNodeSeparateColor'); l.new(one['Color'], split.inputs[0]); shade = n.new('ShaderNodeSeparateColor'); l.new(tenant['Color'], shade.inputs[0])
        roll = f('ADD', f('MULTIPLY', split.outputs[0], f('SUBTRACT', 1, office)), f('MULTIPLY', shade.outputs[0], office))
        ramp = n.new('ShaderNodeValToRGB'); ramp.color_ramp.interpolation = 'CONSTANT'; e = ramp.color_ramp.elements; e[0].color = (1, .50, .20, 1); e[1].position = .93; e[1].color = (.66, .84, 1, 1)
        for at, tint in ((.34, (1, .66, .36, 1)), (.72, (1, .83, .60, 1))): e.new(at).color = tint
        l.new(roll, ramp.inputs[0])
        glow = f('MULTIPLY', f('MULTIPLY', f('MULTIPLY', lit, pane), wall), f('ADD', .16, f('MULTIPLY', f('POWER', split.outputs[1], 4), 4.2)))
        window = n.new('ShaderNodeEmission'); l.new(ramp.outputs[0], window.inputs[0]); l.new(f('MULTIPLY', glow, power * lamps), window.inputs[1])
        # 楼体：底部被街灯映暖，往上转成冷灰，层间有横缝
        low = f('EXPONENT', f('DIVIDE', p.outputs[2], -26)); tone = n.new('ShaderNodeMix'); tone.data_type = 'RGBA'; l.new(low, tone.inputs[0]); tone.inputs[6].default_value = (.018, .026, .044, 1); tone.inputs[7].default_value = (.085, .050, .026, 1)
        skin = n.new('ShaderNodeEmission'); l.new(tone.outputs[2], skin.inputs[0]); l.new(f('MULTIPLY', f('MULTIPLY', f('MULTIPLY', haze, f('MULTIPLY', f('SUBTRACT', 1, f('MULTIPLY', side, .42)), f('ADD', .45, info.outputs['Random']))), f('ADD', .9, f('MULTIPLY', f('GREATER_THAN', f('FRACT', v), .18), .13))), power), skin.inputs[1]); both = n.new('ShaderNodeAddShader'); l.new(window.outputs[0], both.inputs[0]); l.new(skin.outputs[0], both.inputs[1])
        cam = n.new('ShaderNodeCameraData'); fog = n.new('ShaderNodeEmission'); fog.inputs[0].default_value = (.050, .066, .112, 1); fog.inputs[1].default_value = power * haze; k = n.new('ShaderNodeMixShader'); l.new(f('MINIMUM', f('POWER', f('DIVIDE', cam.outputs['View Distance'], far * 1.2), 1.0), .9), k.inputs[0]); l.new(both.outputs[0], k.inputs[1]); l.new(fog.outputs[0], k.inputs[2]); o = n.new('ShaderNodeOutputMaterial'); l.new(k.outputs[0], o.inputs[0])
        if floor: self.box(self.glow('远处地面', (.034, .027, .022), power), centre[0], ground - .3, centre[2], far * 2.4, .1, far * 2.4, where=self.far, bevel=0)
        beacon = self.glow('航标灯', '#ff3a22', 9 * power)
        import bmesh
        def tower(x, z, wx, wz, h, yaw):
            me = bpy.data.meshes.new('楼'); b = bmesh.new(); bmesh.ops.create_cube(b, size=1); bmesh.ops.scale(b, vec=(wx, wz, h), verts=b.verts); bmesh.ops.translate(b, vec=(0, 0, h / 2), verts=b.verts); b.to_mesh(me); b.free(); me.materials.append(m); t = bpy.data.objects.new('楼', me); t.location = P(x, ground, z); t.rotation_euler.z = yaw; self.far.objects.link(t)
        for x, z, wx, wz, h, yaw in lots or (): tower(x, z, wx, wz, h, yaw)
        for i in range(count if lots is None else 0):
            a, d = r.random() * 2 * math.pi, near + (far - near) * r.random() ** 1.5; x, z = centre[0] + d * math.cos(a), centre[2] + d * math.sin(a)
            if gap and gap(x, z): continue
            wx, wz = r.uniform(16, 38), r.uniform(16, 38); h = r.uniform(.18, 1) ** 1.6 * tall * (.55 + .6 * min(1, d / 420)) + 12
            yaw = r.choice((0, 0, .3, -.4, .8))
            for step in range(1 + (r.random() < .45)):
                if step: wx, wz, h = wx * .66, wz * .66, h * r.uniform(1.12, 1.35)
                tower(x, z, wx, wz, h, yaw)
            if h > tall * .75: self.box(beacon, x, ground + h + 1, z, .8, .8, .8, where=self.far, bevel=0)
        w = self.scene.world; g, k = w.node_tree.nodes, w.node_tree.links; g.clear(); c, s_, rr, bg, out = (g.new('ShaderNode' + x) for x in ('TexCoord', 'SeparateXYZ', 'ValToRGB', 'Background', 'OutputWorld')); k.new(c.outputs['Generated'], s_.inputs[0]); k.new(s_.outputs[2], rr.inputs[0]); k.new(rr.outputs[0], bg.inputs[0]); k.new(bg.outputs[0], out.inputs[0]); bg.inputs[1].default_value = power * haze
        e = rr.color_ramp.elements; e[0].color = (.062, .078, .125, 1); e[1].position = .55; e[1].color = (.006, .012, .034, 1); q = e.new(.16); q.color = (.026, .042, .088, 1)

    def glow(self, name, color, power):
        """只发光的材质，用于灯带与灯泡。"""
        if name in self.made: return self.made[name]
        m = self.made[name] = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; n.clear()
        e = n.new('ShaderNodeEmission'); e.inputs[0].default_value = srgb(color) if isinstance(color, str) else tuple(color[:3]) + (1,); e.inputs[1].default_value = power
        l = m.node_tree.links
        if 'distant' in self.look and name.startswith('灯'):  # 这条线以外是远处楼窗：每扇亮度各不相同，约一半熄灭
            geo, at = n.new('ShaderNodeNewGeometry'), n.new('ShaderNodeSeparateXYZ'); l.new(geo.outputs['Position'], at.inputs[0])
            far, dim, mix = (n.new('ShaderNodeMath') for _ in range(3)); far.operation = 'GREATER_THAN'; l.new(at.outputs[1], far.inputs[0]); far.inputs[1].default_value = self.look['distant']
            dim.operation = 'POWER'; l.new(geo.outputs['Random Per Island'], dim.inputs[0]); dim.inputs[1].default_value = 5
            pick = n.new('ShaderNodeMix'); l.new(far.outputs[0], pick.inputs[0]); pick.inputs[2].default_value = 1; l.new(dim.outputs[0], pick.inputs[3]); mix.operation = 'MULTIPLY'; mix.inputs[1].default_value = power; l.new(pick.outputs[0], mix.inputs[0]); l.new(mix.outputs[0], e.inputs[1])
        o = n.new('ShaderNodeOutputMaterial'); l.new(e.outputs[0], o.inputs[0]); return m

    def picture(self, name, source, power=1, lit=True, alpha=False, tint=None):
        """贴图片的材质。source 可为导出的贴图编号或文件路径。"""
        if name in self.made: return self.made[name]
        if source in self.maps:
            import base64; path = os.path.join(bpy.app.tempdir, self.id + source + '.png'); open(path, 'wb').write(base64.b64decode(self.maps[source]['data'].split(',')[1])); source = path
        m = self.made[name] = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links
        t = n.new('ShaderNodeTexImage'); t.image = self.image(source); b = n['Principled BSDF']; colour = t.outputs[0]
        if tint is not None: q = n.new('ShaderNodeVectorMath'); q.operation = 'MULTIPLY'; q.inputs[1].default_value = tuple(tint[:3]); l.new(colour, q.inputs[0]); colour = q.outputs[0]
        if lit: l.new(colour, b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = power; b.inputs['Base Color'].default_value = (.01, .01, .01, 1); b.inputs['Roughness'].default_value = .25
        else: l.new(colour, b.inputs['Base Color']); b.inputs['Roughness'].default_value = .6
        if alpha: l.new(t.outputs[1], b.inputs['Alpha'])
        return m

    def glass(self, name='玻璃', tint='#dfe9ea', rough=.0):
        """薄玻璃：透过为主，斜看时反射变强。不折射，避免薄片出现假厚度。"""
        if name in self.made: return self.made[name]
        m = self.made[name] = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
        a, g, f, x, o = (n.new('ShaderNode' + k) for k in ('BsdfTransparent', 'BsdfGlossy', 'Fresnel', 'MixShader', 'OutputMaterial'))
        a.inputs[0].default_value = srgb(tint); g.inputs['Roughness'].default_value = rough
        # 从背面看时折射率取倒数，否则会被当成全反射而发黑
        side = n.new('ShaderNodeNewGeometry'); k = n.new('ShaderNodeMapRange'); k.inputs[3].default_value, k.inputs[4].default_value = 1.5, 1 / 1.5; l.new(side.outputs['Backfacing'], k.inputs[0]); l.new(k.outputs[0], f.inputs[0])
        l.new(f.outputs[0], x.inputs[0]); l.new(a.outputs[0], x.inputs[1]); l.new(g.outputs[0], x.inputs[2]); l.new(x.outputs[0], o.inputs[0]); return m

    def screen_art(self, seed=0, w=512, h=288):
        """行情终端画面：K 线、均线、成交量和盘口。纯图形，不含文字。"""
        path = os.path.join(bpy.app.tempdir, f'终端{seed}.png')
        r = np.random.default_rng(seed); a = np.zeros((h, w, 3), np.float32); a[:] = (.012, .020, .034); up, down = (.10, .62, .42), (.72, .20, .14)
        def box(x, y, bw, bh, c): a[max(0, int(y)):max(0, int(y + bh)), max(0, int(x)):max(0, int(x + bw))] = c
        box(0, 0, w, 16, (.03, .06, .10)); chart = int(w * .66)
        for y in range(40, h - 60, 32): box(10, y, chart - 16, 1, (.035, .055, .08))
        v = 110 + np.cumsum(r.normal(0, 7, 46)); v = np.clip((v - v.min()) / (np.ptp(v) + 1e-6), 0, 1) * 120 + 40; x0 = 14; step = (chart - 24) / 46
        for i in range(1, 46):
            c = up if v[i] < v[i - 1] else down; lo, hi = sorted((v[i - 1], v[i])); box(x0 + i * step + step * .35, lo - r.uniform(2, 9), 1, hi - lo + r.uniform(6, 18), c); box(x0 + i * step, lo, step * .7, max(2, hi - lo), c); q = r.uniform(4, 30); box(x0 + i * step, h - 14 - q, step * .7, q, tuple(k * .5 for k in c))
        m = np.convolve(v, np.ones(7) / 7, 'same')
        for i in range(4, 42):
            for k in range(int(step) + 1): box(x0 + i * step + k, m[i] + (m[i + 1] - m[i]) * k / step, 2, 2, (.95, .62, .18))
        for i in range(17):
            y = 26 + i * 15; c = up if i < 8 else down; box(chart + 8, y, r.uniform(26, 60), 4, tuple(k * .8 for k in c)); box(chart + 76, y, r.uniform(20, 42), 4, (.42, .52, .6)); box(chart + 128, y, r.uniform(14, 34), 4, (.25, .33, .4))
        i = bpy.data.images.new('t', w, h); b = np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055); i.pixels.foreach_set(np.concatenate([b[::-1], np.ones((h, w, 1), np.float32)], -1).astype(np.float32).ravel()); i.filepath_raw = path; i.file_format = 'PNG'; i.save(); return path

    # ---------- 导入 ----------
    def items(self):
        """每个网格的摘要，供场所脚本挑选：外框（场所坐标）、颜色、是否发光等。"""
        if hasattr(self, '_items'): return self._items
        self._items = []
        for i, x in enumerate(self.data['meshes']):
            g, m = self.geo[x['geometry']], self.mats[x['materials'][0]]; pos = np.array(g['position']).reshape(-1, 3); w = np.array(x['matrix']).reshape(4, 4).T
            mats = [w @ np.array(x['instances'][k:k + 16]).reshape(4, 4).T for k in range(0, len(x['instances']), 16)] if x['instances'] else [w]
            hom = np.c_[pos, np.ones(len(pos))]; pts = np.concatenate([(hom @ q.T)[:, :3] for q in mats]) if mats else np.zeros((1, 3))
            c = m.get('color') or [1, 1, 1]
            self._items.append({'i': i, 'key': x['key'], 'name': x['name'], 'type': g['type'], 'lo': pts.min(0), 'hi': pts.max(0), 'mats': mats, 'mat': m, 'mesh': x, 'color': '%02x%02x%02x' % tuple(round(255 * min(1, (v * 12.92 if v <= .0031308 else 1.055 * v ** (1 / 2.4) - .055))) for v in c[:3]),
                'basic': m['type'] == 'MeshBasicMaterial', 'map': m.get('map'), 'clear': bool(m.get('transparent')), 'shown': x['seen'] and m['visible'], 'moved': x['moved'], 'people': x['people'], 'localized': x['localized']})
        return self._items

    def mesh(self, item, k=None):
        """还原一个网格；k 指定实例序号，不给则合并全部实例。"""
        g = self.geo[item['mesh']['geometry']]; pos = np.array(g['position'], np.float32).reshape(-1, 3); index = np.array(g['index'] if g['index'] else range(len(pos))).reshape(-1, 3)
        if g['range']: index = index[g['range']['start'] // 3:(g['range']['start'] + g['range']['count']) // 3]
        uv = np.array(g['uv'], np.float32).reshape(-1, 2) if g['uv'] else None
        mats = item['mats'] if k is None else [item['mats'][k]]; hom = np.c_[pos, np.ones(len(pos))]
        co, faces, uvs = [], [], []
        for n, q in enumerate(mats):
            p = (hom @ q.T)[:, :3]; co.append(np.c_[p[:, 0], -p[:, 2], p[:, 1]]); f = index + n * len(pos)
            faces.append(f[:, ::-1] if np.linalg.det(q[:3, :3]) < 0 else f)
            if uv is not None: uvs.append(uv)
        co, faces = np.concatenate(co), np.concatenate(faces); me = bpy.data.meshes.new(item['key']); me.from_pydata(co.tolist(), [], faces.tolist())
        if uv is not None:
            all_uv = np.concatenate(uvs); loops = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', loops); me.uv_layers.new().data.foreach_set('uv', all_uv[loops].ravel())
        return bpy.data.objects.new(item['name'] or item['key'], me)

    def add(self, o, mat=None, bevel=None, where=None, smooth=True):
        (where or self.solid).objects.link(o)
        if mat: o.data.materials.clear(); o.data.materials.append(mat)
        if bevel is None: bevel = self.look['bevel']
        if bevel:
            weld = o.modifiers.new('焊接', 'WELD'); weld.merge_threshold = .0005
            b = o.modifiers.new('倒角', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(40); b.use_clamp_overlap = True; b.harden_normals = False
        if smooth:
            for p in o.data.polygons: p.use_smooth = True
            o.modifiers.new('平滑', 'WEIGHTED_NORMAL').keep_sharp = True
        return o

    def bring(self, item, mat, bevel=None, where=None):
        """沿用原几何，只换材质并倒角。原网格在页面上隐藏。"""
        if item['moved']: return None  # 会动或随数据变化的件留给页面
        self.hide(item); size = item['hi'] - item['lo']
        if bevel is None: bevel = min(self.look['bevel'], float(sorted(size)[0]) * .3 if len(item['mats']) == 1 and item['type'] == 'BoxGeometry' else self.look['bevel'] * .5)
        return self.add(self.mesh(item), mat, bevel if item['type'] != 'PlaneGeometry' else 0, where)

    def keep(self, item, test):
        """只保留 test(位置, 尺寸) 为真的实例，其余在页面上一并隐藏。"""
        q = item['mats']; ok = [k for k, m in enumerate(q) if test(m[:3, 3], np.linalg.norm(m[:3, :3], axis=0))]; item['mats'] = [q[k] for k in ok]; t = item['mesh']['tints']
        if t: item['mesh']['tints'] = [v for k in ok for v in t[k * 3:k * 3 + 3]]

    def hide(self, *items):
        for item in items: self.hidden.add(item['key'])

    # ---------- 造件 ----------
    def box(self, mat, x, y, z, w, h, d, yaw=0, bevel=None, where=None):
        import bmesh
        me = bpy.data.meshes.new('box'); b = bmesh.new(); bmesh.ops.create_cube(b, size=1); b.to_mesh(me); b.free()
        o = bpy.data.objects.new('box', me); me.transform(Matrix.Diagonal((w, d, h, 1))); o.location = P(x, y, z); o.rotation_euler.z = yaw
        if bevel is None: bevel = min(self.look['bevel'], min(w, h, d) * .3)
        return self.add(o, mat, bevel, where, smooth=bool(bevel))  # 不倒角时不能平滑，否则窄面法线歪掉，贴图会拉丝

    def boxes(self, mat, items, yaw=0, where=None, bevel=0):
        """许多盒子合成一个网格，items 为 [(x, y, z, 宽, 高, 深)...]。"""
        if not len(items): return
        a = np.array(items, np.float64); unit = np.array([(i, j, k) for i in (-.5, .5) for j in (-.5, .5) for k in (-.5, .5)]); c, r = math.cos(yaw), math.sin(yaw)
        v = unit[None] * a[:, None, 3:]; w = np.stack([a[:, None, 0] + v[..., 0] * c + v[..., 2] * r, -(a[:, None, 2] - v[..., 0] * r + v[..., 2] * c), a[:, None, 1] + v[..., 1]], -1).reshape(-1, 3)
        quads = np.array([(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]); f = (quads[None] + np.arange(len(a))[:, None, None] * 8).reshape(-1, 4)
        me = bpy.data.meshes.new('boxes'); me.from_pydata(w.tolist(), [], f.tolist()); return self.add(bpy.data.objects.new('boxes', me), mat, bevel, where, smooth=bool(bevel))

    def face(self, mat, x, y, z, w, h, yaw=0, pitch=0, where=None):
        """带贴图坐标的单面矩形，正面朝场所的 +z。"""
        me = bpy.data.meshes.new('face'); me.from_pydata([(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)], [], [(0, 1, 2, 3)]); me.uv_layers.new().data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1])
        o = bpy.data.objects.new('face', me); o.location = P(x, y, z); o.rotation_euler = (pitch, 0, yaw); return self.add(o, mat, 0, where, smooth=False)

    def frame(self, mat, x, y, z, w, h, profile=((0, 0), (0, .035), (.025, .05), (.05, .045), (.07, .02), (.10, .012), (.10, 0)), yaw=0, where=None):
        """竖直面上的矩形线脚，四角斜接。profile 为 [(向内收, 向外凸)...]，正面朝 yaw 旋转后的 +z。"""
        co, faces = [], []
        for a, out in profile: co += [(-w / 2 + a, -out, -h / 2 + a), (w / 2 - a, -out, -h / 2 + a), (w / 2 - a, -out, h / 2 - a), (-w / 2 + a, -out, h / 2 - a)]
        for j in range(len(profile) - 1):
            for k in range(4): n = (k + 1) % 4; faces.append((j * 4 + k, j * 4 + n, j * 4 + 4 + n, j * 4 + 4 + k))
        me = bpy.data.meshes.new('frame'); me.from_pydata(co, [], faces); o = bpy.data.objects.new('frame', me); o.location = P(x, y, z); o.rotation_euler.z = yaw; return self.add(o, mat, 0, where, smooth=False)

    def panels(self, mat, x, y, z, w, h, cols, rows=1, yaw=0, gap=.22, field=None):
        """一面墙的护墙板：cols × rows 个线脚框，field 给出则框内另铺一种材质。"""
        c, r = math.cos(yaw), math.sin(yaw); cw, ch = w / cols, h / rows
        for i in range(cols):
            for j in range(rows):
                u = -w / 2 + cw * (i + .5); at = (x + u * c, y - h / 2 + ch * (j + .5), z - u * r); self.frame(mat, *at, cw - gap, ch - gap, yaw=yaw)
                if field: self.face(field, at[0] + .006 * r, at[1], at[2] + .006 * c, cw - gap - .18, ch - gap - .18, yaw=yaw)

    def wire(self, mat, points, radius=.03, closed=False, sides=3, where=None):
        """沿任意空间折线的圆杆。"""
        c = bpy.data.curves.new('杆', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = radius; c.bevel_resolution = sides; c.use_fill_caps = True; q = c.splines.new('POLY'); q.points.add(len(points) - 1); q.use_cyclic_u = closed
        for a, b in zip(q.points, points): a.co = (*P(*b), 1)
        o = bpy.data.objects.new('杆', c); c.materials.append(mat); (where or self.solid).objects.link(o); return o

    def night(self, power=.8):
        """窗玻璃：按视线方向取窗外全景（panorama.py 出图），每扇窗看到的是同一座远处的城市；斜看带室内反光。"""
        if '夜窗' in self.made: return self.made['夜窗']
        m = self.made['夜窗'] = bpy.data.materials.new('夜窗'); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; g = n.new('ShaderNodeNewGeometry')
        look = n.new('ShaderNodeVectorMath'); look.operation = 'SCALE'; look.inputs['Scale'].default_value = -1; l.new(g.outputs['Incoming'], look.inputs[0])
        path = os.path.join(self.assets, '夜城全景.exr'); image = self.images.get(path) or bpy.data.images.load(path); self.images[path] = image
        t = n.new('ShaderNodeTexEnvironment'); t.image = image; l.new(look.outputs[0], t.inputs[0]); l.new(t.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = power * self.look.get('view', 1); b.inputs['Base Color'].default_value = (.004, .005, .008, 1); b.inputs['Roughness'].default_value = .04; return m

    def pane(self, *items):
        """把画着天际线的窗外贴图换成夜窗。"""
        for item in items: self.hide(item); self.add(self.mesh(item), self.night(), 0, smooth=False)

    def lathe(self, mat, profile, at=(0, 0, 0), steps=48, flute=0, where=None):
        """profile 为 [(半径, 高度)...]，绕竖轴旋转成型。flute>0 时按该深度压出竖槽。"""
        me = bpy.data.meshes.new('lathe'); co, faces = [], []
        for r, h in profile:
            for s in range(steps):
                a = 2 * math.pi * s / steps; k = r - (flute * (.5 + .5 * math.cos(a * steps / 4)) if flute and .12 < (h - profile[0][1]) / max(1e-6, profile[-1][1] - profile[0][1]) < .9 else 0); co.append((k * math.cos(a), k * math.sin(a), h))
        for j in range(len(profile) - 1):
            for s in range(steps): t = (s + 1) % steps; faces.append((j * steps + s, j * steps + t, (j + 1) * steps + t, (j + 1) * steps + s))
        faces += [tuple(reversed(range(steps))), tuple(range((len(profile) - 1) * steps, len(profile) * steps))]
        me.from_pydata(co, [], faces); o = bpy.data.objects.new('lathe', me); o.location = P(*at); self.add(o, mat, 0, where, smooth=False)
        for p in me.polygons: p.use_smooth = len(p.vertices) == 4
        o.modifiers.new('棱', 'EDGE_SPLIT').split_angle = math.radians(35); return o

    def sweep(self, mat, path, section, closed=False, up=(0, 1, 0), where=None):
        """沿水平路径扫出线脚。section 为 [(外伸, 高度)...]，path 为场所坐标点列。"""
        pts = [Vector(p) for p in path]; co, faces, n, m = [], [], len(path), len(section)
        for i, p in enumerate(pts):
            a = pts[(i - 1) % n] if closed or i else p; b = pts[(i + 1) % n] if closed or i < n - 1 else p
            d1, d2 = (p - a), (b - p); d1 = d1.normalized() if d1.length else d2.normalized(); d2 = d2.normalized() if d2.length else d1
            t = (d1 + d2).normalized(); side = Vector((-t.z, 0, t.x)); k = 1 / max(.35, side.dot(Vector((-d1.z, 0, d1.x))))
            co += [P(*(p + side * s * k + Vector((0, h, 0)))) for s, h in section]
        for i in range(n if closed else n - 1):
            for j in range(m): u = (i + 1) % n; v = (j + 1) % m; faces.append((i * m + j, u * m + j, u * m + v, i * m + v))
        if not closed: faces += [tuple(range(m)), tuple(reversed(range((n - 1) * m, n * m)))]
        me = bpy.data.meshes.new('sweep'); me.from_pydata([tuple(c) for c in co], [], faces); o = bpy.data.objects.new('sweep', me)
        import bmesh; b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free()
        return self.add(o, mat, 0, where)

    def model(self, name, height=None, width=None):
        """读入 Poly Haven 模型，合成一个对象，底面中心放到原点。返回模板，用 place() 摆放。"""
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(self.assets, name, name + '.gltf')); new = [o for o in bpy.data.objects if o not in before]
        parts = [o for o in new if o.type == 'MESH']
        for o in parts: o.data = o.data.copy(); o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix()
        with bpy.context.temp_override(active_object=parts[0], selected_editable_objects=parts): bpy.ops.object.join()
        o = parts[0]
        for x in new:
            try:
                if x != o: bpy.data.objects.remove(x)
            except ReferenceError: pass
        co = np.array([v.co for v in o.data.vertices]); lo, hi = co.min(0), co.max(0); k = height / (hi[2] - lo[2]) if height else width / (hi[0] - lo[0]) if width else 1
        o.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])))
        for c in o.users_collection: c.objects.unlink(o)
        o['size'] = [float(v) for v in (hi - lo) * k]; return o

    def place(self, template, x, y, z, yaw=0, scale=1, where=None):
        o = bpy.data.objects.new(template.name, template.data); o.location = P(x, y, z); o.rotation_euler.z = yaw; o.scale = (scale,) * 3
        for m in template.modifiers:
            n = o.modifiers.new(m.name, m.type)
            for k in m.bl_rna.properties.keys():
                if k not in ('name', 'type', 'rna_type') and not m.bl_rna.properties[k].is_readonly:
                    try: setattr(n, k, getattr(m, k))
                    except Exception: pass
        (where or self.solid).objects.link(o); return o

    def group(self, build):
        """把 build() 里新造的件合成一个模板，便于重复摆放。"""
        before = set(self.solid.objects); build(); parts = [o for o in self.solid.objects if o not in before]; dg = bpy.context.evaluated_depsgraph_get(); dg.update()
        fresh = []
        for o in parts:
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world); fresh.append(bpy.data.objects.new('件', me)); self.solid.objects.link(fresh[-1])
        for o in parts: bpy.data.objects.remove(o)
        with bpy.context.temp_override(active_object=fresh[0], selected_editable_objects=fresh): bpy.ops.object.join()
        # 首个件没有贴图坐标时，合并后的坐标层不会自动启用
        o = fresh[0]; layers = o.data.uv_layers
        if layers: layers.active = layers[0]; layers[0].active_render = True
        self.solid.objects.unlink(o); return o

    # ---------- 灯 ----------
    def world(self, color, power):
        w = bpy.data.worlds.new('环境'); self.scene.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = srgb(color); b.inputs[1].default_value = power

    def sky(self, name, power=1, yaw=0, light=.3):
        """夜景环境图：镜头直接看到的亮度为 power，照进屋里的亮度按 light 折算。"""
        path = os.path.join(self.assets, name, 'env.hdr')
        if not os.path.exists(path): print('缺少夜景环境图', name); return self.world('#0d1a2e', .6)
        w = self.scene.world; n, l = w.node_tree.nodes, w.node_tree.links; n.clear()
        c, m, t, b, p, k, o = (n.new('ShaderNode' + x) for x in ('TexCoord', 'Mapping', 'TexEnvironment', 'Background', 'LightPath', 'MapRange', 'OutputWorld'))
        t.image = bpy.data.images.load(path); m.inputs['Rotation'].default_value = (0, 0, yaw); l.new(c.outputs['Generated'], m.inputs[0]); l.new(m.outputs[0], t.inputs[0]); l.new(t.outputs[0], b.inputs[0])
        k.inputs[3].default_value = power * light; k.inputs[4].default_value = power; l.new(p.outputs['Is Diffuse Ray'], k.inputs[0]); k.inputs[3].default_value, k.inputs[4].default_value = power, power * light; l.new(k.outputs[0], b.inputs[1]); l.new(b.outputs[0], o.inputs[0])

    def area(self, at, to, size, power, color='#ffe2bd', shape=None, spread=180):
        d = bpy.data.lights.new('面光', 'AREA'); d.energy = power * self.look['power']; d.color = srgb(color)[:3]; d.shape = 'RECTANGLE' if isinstance(size, tuple) else (shape or 'DISK'); d.spread = math.radians(spread)
        if isinstance(size, tuple): d.size, d.size_y = size
        else: d.size = size
        o = bpy.data.objects.new('面光', d); self.lamps.objects.link(o); o.location = P(*at); o.rotation_euler = (P(*to) - P(*at)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; return o

    def spot(self, at, to, power, color='#ffdcae', angle=50, blend=.6, radius=.06):
        d = bpy.data.lights.new('射灯', 'SPOT'); d.energy = power * self.look['power']; d.color = srgb(color)[:3]; d.spot_size = math.radians(angle); d.spot_blend = blend; d.shadow_soft_size = radius
        o = bpy.data.objects.new('射灯', d); self.lamps.objects.link(o); o.location = P(*at); o.rotation_euler = (P(*to) - P(*at)).to_track_quat('-Z', 'Y').to_euler(); return o

    def point(self, at, power, color='#ffd9a8', radius=.08):
        d = bpy.data.lights.new('点光', 'POINT'); d.energy = power * self.look['power']; d.color = srgb(color)[:3]; d.shadow_soft_size = radius; o = bpy.data.objects.new('点光', d); self.lamps.objects.link(o); o.location = P(*at); o.visible_camera = False; return o

    # ---------- 出图 ----------
    def camera(self, half=(1.15, .6), eye=None):
        """按场所机位放镜头，视角加宽，留出拖动转头的余量。half 为半宽、半高的正切值。"""
        q = np.array(self.data['cameras'][0]['matrix']).reshape(4, 4).T; seen = np.array([np.array(c['matrix'])[12:15] for c in self.data['cameras']]); q[:3, 3] = eye if eye is not None else (seen.min(0) + seen.max(0)) / 2
        d = bpy.data.cameras.new('机位'); o = bpy.data.objects.new('机位', d); self.scene.collection.objects.link(o); o.matrix_world = TURN @ Matrix(q.tolist()); d.sensor_fit = 'HORIZONTAL'; d.sensor_width = 36; d.lens = 18 / half[0]; d.clip_end = self.look.get('reach', 500); d.clip_start = .05
        self.scene.camera = o; self.half = half; self.eye = q; return o

    def render(self, path, width=1280, samples=96):
        s = self.scene; s.render.engine = 'CYCLES'; c = s.cycles; prefs = bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type = 'METAL'; prefs.get_devices()
        for d in prefs.devices: d.use = d.type == 'METAL'
        c.device = 'GPU'; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.max_bounces = 8; c.diffuse_bounces = 5; c.glossy_bounces = 4; c.transparent_max_bounces = 16; c.sample_clamp_indirect = 6; c.caustics_reflective = c.caustics_refractive = False; c.blur_glossy = .5
        s.render.resolution_x = width; s.render.resolution_y = round(width * self.half[1] / self.half[0]); s.render.resolution_percentage = 100; s.render.film_transparent = False; s.view_settings.view_transform = 'Raw'
        s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'; s.render.filepath = path + '.exr'; bpy.ops.render.render(write_still=True)
        return path + '.exr'

    # ---------- 收尾 ----------
    def shell(self):
        """投射几何：solid 里的全部面，按修改器算好。玻璃等不写深度的件标了 ['clear'] 的跳过。"""
        dg = bpy.context.evaluated_depsgraph_get(); co, tri, base = [], [], 0
        for o in self.solid.objects:
            if o.get('clear'): continue
            e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); n = len(me.vertices)
            v = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', v); v = np.c_[v.reshape(-1, 3), np.ones(n)] @ np.array(o.matrix_world).T
            t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', t); t = t.reshape(-1, 3)
            co.append(np.c_[v[:, 0], v[:, 2], -v[:, 1]]); tri.append(t + base); base += n; e.to_mesh_clear()
        return np.concatenate(co).astype(np.float32), np.concatenate(tri)

    def seen(self, co, tri, eyes, size=(1500, 780)):
        """从各机位射线检查，留下看得见的面以及紧挨着的面。"""
        from mathutils.bvhtree import BVHTree
        tree = BVHTree.FromPolygons(co.tolist(), tri.tolist(), all_triangles=True); keep = np.zeros(len(tri), bool); q = self.eye
        for k, eye in enumerate(eyes):
            w, h = size if k == 0 else (size[0] // 2, size[1] // 2); wide = 1 if k < 3 else 1.3; u, v = np.meshgrid((np.arange(w) + .5) / w * 2 - 1, (np.arange(h) + .5) / h * 2 - 1); d = np.stack([u.ravel() * self.half[0] * wide, v.ravel() * self.half[1] * wide, -np.ones(w * h)], 1) @ q[:3, :3].T; e = Vector(eye); cast = tree.ray_cast
            keep[[i for i in (cast(e, r)[2] for r in d.tolist()) if i is not None]] = True
        near = np.zeros(len(co), bool); near[tri[keep].ravel()] = True; return tri[near[tri].any(1)]

    def finish(self, exr, out, crop, eyes=(), fold=None, sides=()):
        """写出底图、投射几何原始数据和说明。"""
        from preview import read, write, gain
        def pack(path, target, exposure=None):
            a = np.nan_to_num(np.maximum(read(path)[..., :3], 0)); exposure = exposure or gain(a, crop, self.look['key']); a = a * exposure; a = a / (1 + a); a = np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055); write(a, target, 'WEBP', 88); return exposure
        exposure = pack(exr, f'{out}/{self.id}.webp'); back = self.look.get('back')
        if back:  # 镜头会移动的露天场所另存一张没有前景的背景，免得前景在天空里留下重影
            for part in (self.solid, self.extra, self.lamps): part.hide_render = True
            lens = self.scene.camera.data; lens.lens /= 1.35  # 视野比底图宽 1.35 倍，拖到两侧也有画面；页面 plate.js 的 WIDE 与此一致
            pack(self.render(f'{out}/{self.id}-back', 2600, 48), f'{out}/{self.id}-back.webp', exposure); lens.lens *= 1.35
            for part in (self.solid, self.extra, self.lamps): part.hide_render = False
        views = []
        if sides:  # 镜头会推近的机位各出一张侧图，竖着拼成一张；主图里被挡住的面由页面改从侧图取色
            o = self.scene.camera; keep = (o.matrix_world.copy(), o.data.lens, self.half); strips = []
            for i, (eye, look, half) in enumerate(sides):
                z = np.subtract(eye, look).astype(float); z /= np.linalg.norm(z); x = np.cross((0, 1, 0), z); x /= np.linalg.norm(x); q = np.eye(4); q[:3, 0], q[:3, 1], q[:3, 2], q[:3, 3] = x, np.cross(z, x), z, eye
                o.matrix_world = TURN @ Matrix(q.tolist()); o.data.lens = 18 / half[0]; self.half = half; a = np.maximum(np.nan_to_num(read(self.render(f'{out}/{self.id}-side{i}', 1800, 40))[..., :3]), 0) * exposure; a = a / (1 + a)
                strips.append(np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)); views.append({'camera': [round(float(v), 6) for v in q.T.ravel()], 'half': half})
            o.matrix_world, o.data.lens, self.half = keep; write(np.concatenate(strips), f'{out}/{self.id}-side.webp', 'WEBP', 86)
        co, tri = self.shell(); total = len(tri); home = self.eye[:3, 3]; sway = np.array([c['matrix'][12:15] for c in self.data['cameras']]); eyes = [home, *(home + np.array(d) for d in ((.4, .25, 0), (-.4, -.25, 0))), sway.min(0), sway.max(0), *map(np.array, eyes)]
        tri = self.seen(co, tri, eyes); used, tri = np.unique(tri, return_inverse=True); co, tri = co[used], tri.reshape(-1, 3)
        co.astype('<f4').tofile(f'{out}/{self.id}.pos'); tri.astype('<u4').tofile(f'{out}/{self.id}.idx')
        json.dump({'camera': [round(float(v), 6) for v in self.eye.T.ravel()], 'half': self.half, **({'fold': fold} if fold else {}), **({'back': back} if back else {}), **({'sides': views} if views else {}), 'hide': sorted(self.hidden)}, open(f'{out}/{self.id}.raw.json', 'w')); print('面数', total, '→', len(tri), '顶点', len(co))
