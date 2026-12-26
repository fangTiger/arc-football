# 夜市烘焙用的建模工具：材质、基本形体、布篷和灯。坐标用 Blender 习惯：x 向右，-y 朝前，z 向上，单位米。
import math
import random

import bpy
import bmesh
import numpy as np

srgb = lambda h: tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))
M = {}


def material(name, color, second=None, kind='grain', scale=6., emit=0., cloth=0., image=None):
    """kind 决定花纹：grain 颗粒、wood 木纹、stripe 竖条、bamboo 横圈、plain 纯色。cloth 为透光比例。"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, wire = m.node_tree.nodes, m.node_tree.links.new
    nodes.clear()
    out, place = nodes.new('ShaderNodeOutputMaterial'), nodes.new('ShaderNodeNewGeometry')
    if image:
        uv, tex, glow = nodes.new('ShaderNodeUVMap'), nodes.new('ShaderNodeTexImage'), nodes.new('ShaderNodeEmission')
        uv.uv_map, tex.image = 'Art', bpy.data.images.load(image)
        glow.inputs[1].default_value = emit
        wire(uv.outputs[0], tex.inputs[0]); wire(tex.outputs[0], glow.inputs[0]); wire(glow.outputs[0], out.inputs[0])
        M[name] = m
        return m
    if emit:
        glow = nodes.new('ShaderNodeEmission')
        glow.inputs[0].default_value, glow.inputs[1].default_value = (*srgb(color), 1), emit
        wire(glow.outputs[0], out.inputs[0])
        M[name] = m
        return m
    a, b = srgb(color), srgb(second or color)
    split, dirt, mix = nodes.new('ShaderNodeSeparateXYZ'), nodes.new('ShaderNodeTexNoise'), nodes.new('ShaderNodeMix')
    wire(place.outputs['Position'], split.inputs[0]); wire(place.outputs['Position'], dirt.inputs['Vector'])
    dirt.inputs['Scale'].default_value, dirt.inputs['Detail'].default_value = 1.7, 6
    mix.data_type = 'RGBA'
    mix.inputs[6].default_value, mix.inputs[7].default_value = (*a, 1), (*b, 1)
    if kind == 'stripe':
        wave, step = nodes.new('ShaderNodeMath'), nodes.new('ShaderNodeMath')
        wave.operation, wave.inputs[1].default_value = 'PINGPONG', .4
        step.operation, step.inputs[1].default_value = 'GREATER_THAN', .2
        wire(split.outputs[0], wave.inputs[0]); wire(wave.outputs[0], step.inputs[0]); wire(step.outputs[0], mix.inputs[0])
    elif kind in ('wood', 'bamboo'):
        grow, grain = nodes.new('ShaderNodeMapping'), nodes.new('ShaderNodeTexNoise')
        grow.inputs['Scale'].default_value = (.6, 6, 14) if kind == 'wood' else (.4, .4, 26)
        grain.inputs['Scale'].default_value = scale * .5
        wire(place.outputs['Position'], grow.inputs[0]); wire(grow.outputs[0], grain.inputs['Vector']); wire(grain.outputs[0], mix.inputs[0])
    else:
        grain = nodes.new('ShaderNodeTexNoise')
        grain.inputs['Scale'].default_value = scale
        wire(place.outputs['Position'], grain.inputs['Vector']); wire(grain.outputs[0], mix.inputs[0])
    # 旧渍：大片明暗不匀
    worn, shade = nodes.new('ShaderNodeMapRange'), nodes.new('ShaderNodeVectorMath')
    worn.inputs[1].default_value, worn.inputs[2].default_value, worn.inputs[3].default_value, worn.inputs[4].default_value = .3, .7, .62, 1.12
    shade.operation = 'SCALE'
    wire(dirt.outputs[0], worn.inputs[0]); wire(mix.outputs[2], shade.inputs[0]); wire(worn.outputs[0], shade.inputs['Scale'])
    face = nodes.new('ShaderNodeBsdfDiffuse')
    wire(shade.outputs[0], face.inputs[0])
    if cloth:
        through, blend = nodes.new('ShaderNodeBsdfTranslucent'), nodes.new('ShaderNodeMixShader')
        blend.inputs[0].default_value = cloth
        wire(shade.outputs[0], through.inputs[0]); wire(face.outputs[0], blend.inputs[1]); wire(through.outputs[0], blend.inputs[2]); wire(blend.outputs[0], out.inputs[0])
    else:
        wire(face.outputs[0], out.inputs[0])
    M[name] = m
    return m


class Part:
    """累积一件模型的面。goods 为真的面（果堆底托）之后由高模投射。"""

    def __init__(self, name, at=(0, 0, 0)):
        self.name, self.at = name, at
        self.points, self.faces, self.mats, self.art = [], [], [], []

    def face(self, mat, corners, art=None):
        n = len(self.points)
        self.points += [tuple(c) for c in corners]
        self.faces.append(tuple(range(n, n + len(corners))))
        self.mats.append(mat)
        self.art.append(art or [(0, 0)] * len(corners))

    def box(self, mat, x0, x1, y0, y1, z0, z1, skip=''):
        sides = {'f': [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], 'b': [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)],
                 'l': [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], 'r': [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
                 't': [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], 'd': [(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)]}
        for key, corners in sides.items():
            if key not in skip:
                self.face(mat, corners)

    def tube(self, mat, a, b, r, n=6, r2=None, caps=False):
        a, b = np.array(a, float), np.array(b, float)
        d = (b - a) / np.linalg.norm(b - a)
        u = np.cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u)
        v = np.cross(d, u)
        ring = lambda c, k: [c + k * (u * math.cos(math.tau * i / n) + v * math.sin(math.tau * i / n)) for i in range(n)]
        low, high = ring(a, r), ring(b, r if r2 is None else r2)
        for i in range(n):
            j = (i + 1) % n
            self.face(mat, [low[i], low[j], high[j], high[i]])
        if caps:
            self.face(mat, high)

    def lathe(self, mat, x, y, profile, n=16):
        """profile 为 [(半径, 高度)]，自下而上。"""
        ring = lambda r, z: [(x + r * math.cos(math.tau * i / n), y + r * math.sin(math.tau * i / n), z) for i in range(n)]
        for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
            low, high = ring(r0, z0), ring(r1, z1)
            for i in range(n):
                j = (i + 1) % n
                self.face(mat, [low[i], low[j], high[j], high[i]] if min(r0, r1) > 1e-4 else [low[i], low[j], high[i]] if r1 < 1e-4 else [low[i], high[j], high[i]])

    def grid(self, mat, rows, thick=0.):
        """一片布：rows 为逐行的点。thick 大于零时背面再加一层，朝内。"""
        for i in range(len(rows) - 1):
            for k in range(len(rows[0]) - 1):
                q = [rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]]
                self.face(mat, q)
                if thick:
                    a, b, c = (np.array(q[t], float) for t in (0, 1, 3))
                    n = np.cross(b - a, c - a); n *= -thick / max(1e-6, np.linalg.norm(n))
                    self.face(mat, [tuple(np.array(p) + n) for p in reversed(q)])

    def build(self, tag=0):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces)
        used = list(dict.fromkeys(self.mats))
        for mat in used:
            mesh.materials.append(M[mat])
        mesh.polygons.foreach_set('material_index', [used.index(mat) for mat in self.mats])
        mesh.uv_layers.new(name='Art').data.foreach_set('uv', np.array([p for face in self.art for p in face], np.float32).ravel())
        mesh.attributes.new('tag', 'INT', 'FACE').data.foreach_set('value', np.full(len(self.faces), tag, np.int32))
        # 焊接相接的边，展开贴图时整片布、整根管才会连在一起
        weld = bmesh.new(); weld.from_mesh(mesh)
        bmesh.ops.remove_doubles(weld, verts=weld.verts, dist=.0008)
        weld.to_mesh(mesh); weld.free(); mesh.update()
        made = bpy.data.objects.new(self.name, mesh)
        made.location = self.at
        bpy.context.collection.objects.link(made)
        return made


def lamp(x, y, z, watts, color='#ffb867', size=.07, kind='POINT', aim=None, angle=70):
    data = bpy.data.lights.new('灯', kind)
    data.energy, data.color, data.shadow_soft_size = watts, srgb(color), size
    made = bpy.data.objects.new('灯', data)
    made.location = (x, y, z)
    if kind == 'SPOT':
        from mathutils import Vector
        data.spot_size, data.spot_blend = math.radians(angle), .7
        made.rotation_euler = (Vector(aim) - Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(made)
    return made


def pile(at, x0, x1, y0, y1, z0, z1, mat, r, seed, squash=1.):
    """在斜面托盘上堆一层圆果，作为高模投到底托上。"""
    roll, balls = random.Random(seed), []
    ball = bmesh.new()
    bmesh.ops.create_icosphere(ball, subdivisions=2, radius=1)
    shape = bpy.data.meshes.new('果'); ball.to_mesh(shape); ball.free()
    shape.materials.append(M[mat]); shape.shade_smooth()
    nx, ny = max(1, int((x1 - x0) / (r * 1.8))), max(1, int((y1 - y0) / (r * 1.7)))
    for layer in range(2):
        for i in range(nx - layer):
            for j in range(ny - layer):
                s, t = (i + .5 + layer * .5) / nx, (j + .5 + layer * .5) / ny
                made = bpy.data.objects.new('果', shape)
                k = r * roll.uniform(.88, 1.08)
                made.scale = (k, k, k * squash)
                made.location = (at[0] + x0 + (x1 - x0) * s + roll.uniform(-.2, .2) * r, at[1] + y0 + (y1 - y0) * t + roll.uniform(-.2, .2) * r, at[2] + z0 + (z1 - z0) * t + r * (.7 + layer * 1.15))
                made.rotation_euler = (roll.random(), roll.random(), roll.random() * 6)
                bpy.context.collection.objects.link(made)
                balls.append(made)
    return balls
