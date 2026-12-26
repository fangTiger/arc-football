"""把街景里的 20 名真人渲染成看台观众图块。

用法：blender -b --factory-startup -P spectators.py -- 动作素材目录 输出目录
动作素材目录含 anim/*.fbx；人物直接读取 public/assets/street/people*。
输出 crowd.webp（彩色加透明）和 crowd-mask.webp（上衣范围，用来换成队色）。
每列一个人，每行一种姿势：坐、坐（换姿势）、坐着鼓掌两帧、起立举手、跳起。
"""
import json
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import athletes  # noqa: E402
import people as kit  # noqa: E402

SOURCE, OUT = kit.SOURCE, kit.OUT
STREET = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/street/')
CELL = (112, 176)                    # 每格像素
WIDE, HIGH = 1.5, 1.5 * 176 / 112    # 每格对应的米数
ROWS = 6
LOWER = ['Root', 'Pelvis'] + [side + ' ' + part for side in 'LR' for part in ['Thigh', 'Calf', 'Foot', 'Toe0']]


def street():
    """读取街景人物的网格。"""
    with open(STREET + 'people.json') as file:
        info = json.load(file)
    data = open(STREET + 'people.bin', 'rb').read()
    take = lambda kind, at, count, shape: np.frombuffer(data, kind, count, at).reshape(shape)
    people = []
    for i, person in enumerate(info['people']):
        level = person['levels'][0]
        at, n = level['at'], level['vertices']
        people.append({'sex': person['sex'], 'hips': person['hips'], 'image': f'{STREET}people-{i:02}.webp',
                       'points_': take('<i2', at[0], n * 4, (-1, 4))[:, :3] / 32767 * 2, 'hair': take('i1', at[1], n * 4, (-1, 4))[:, 3] > 60,
                       'uv': take('<u2', at[2], n * 2, (-1, 2)) / 65535, 'joints_': take('u1', at[3], n * 4, (-1, 4)).astype(int),
                       'weights_': take('u1', at[4], n * 4, (-1, 4)).astype(float), 'faces_': take('<u2', at[5], level['indices'], (-1, 3)).astype(int),
                       'inverse_': take('<f4', person['inverse'], info['bones'] * 12, (-1, 3, 4)), 'offsets_': take('<f4', person['offsets'], info['bones'] * 3, (-1, 3))})
    return people, info['parents']


def material(path, masked):
    made = bpy.data.materials.new('m')
    made.use_nodes = True
    nodes, wire = made.node_tree.nodes, made.node_tree.links.new
    nodes.clear()
    out, image = nodes.new('ShaderNodeOutputMaterial'), nodes.new('ShaderNodeTexImage')
    image.image = bpy.data.images.load(path, check_existing=True)
    image.image.alpha_mode = 'CHANNEL_PACKED'
    hair, cut, clear, mix = nodes.new('ShaderNodeAttribute'), nodes.new('ShaderNodeMath'), nodes.new('ShaderNodeBsdfTransparent'), nodes.new('ShaderNodeMixShader')
    hair.attribute_name = 'hair'
    cut.operation = 'MULTIPLY'
    less = nodes.new('ShaderNodeMath')
    less.operation, less.inputs[1].default_value = 'LESS_THAN', .4
    wire(image.outputs['Alpha'], less.inputs[0])
    wire(less.outputs[0], cut.inputs[0])
    wire(hair.outputs['Fac'], cut.inputs[1])
    if masked:
        look, shirt, split = nodes.new('ShaderNodeEmission'), nodes.new('ShaderNodeAttribute'), nodes.new('ShaderNodeSeparateColor')
        shirt.attribute_name = 'shirt'
        gap, warm, both = (nodes.new('ShaderNodeMath') for _ in range(3))
        gap.operation, warm.operation, both.operation = 'SUBTRACT', 'LESS_THAN', 'MULTIPLY'
        warm.inputs[1].default_value = .075          # 红减蓝超过这个值的当作皮肤
        wire(image.outputs['Color'], split.inputs[0])
        wire(split.outputs[0], gap.inputs[0])
        wire(split.outputs[2], gap.inputs[1])
        wire(gap.outputs[0], warm.inputs[0])
        wire(warm.outputs[0], both.inputs[0])
        wire(shirt.outputs['Fac'], both.inputs[1])
        wire(both.outputs[0], look.inputs['Strength'])
        shade = look
    else:
        shade = nodes.new('ShaderNodeBsdfPrincipled')
        shade.inputs['Roughness'].default_value = .75
        shade.inputs['Specular IOR Level'].default_value = .25
        wire(image.outputs['Color'], shade.inputs['Base Color'])
    wire(cut.outputs[0], mix.inputs[0])
    wire(shade.outputs[0], mix.inputs[1])
    wire(clear.outputs[0], mix.inputs[2])
    wire(mix.outputs[0], out.inputs['Surface'])
    return made


def blend(lower, upper):
    """下半身取坐姿，上半身取鼓掌或欢呼。"""
    keep = [athletes.AT[name] for name in LOWER]
    turns = upper[0].copy()
    turns[keep] = lower[0][keep]
    return turns, lower[1]


def poses(links):
    """按性别给出六种姿势，每种为（四元数，根节点位置）。"""
    made = {}
    rig = kit.load(os.path.join(SOURCE, 'anim', 'm_idle_neutral_01.fbx'))
    bpy.context.scene.frame_set(1)
    base = np.array([np.array(m) for m in kit.frame_pose(rig)])
    base[:, 0, 3] -= base[0, 0, 3]
    base[:, 2, 3] -= base[0, 2, 3]
    stand = float(base[0, 1, 3])
    acts = {name: athletes.play(keys, links) for name, _, keys in athletes.authored(base, athletes.children(links)) if name in ('joy', 'raise')}
    for sex in 'fm':
        sit, clap, cheer = (kit.read_clip(f'{sex}_{name}', False) for name in ('sit_chair_idle_neutral_01', 'claphands_01', 'cheer_01'))
        at = lambda clip, part: (clip['turns'][int(part * (len(clip['turns']) - 1))], clip['places'][int(part * (len(clip['turns']) - 1))])
        # 两手距离最近和最远的两帧
        hands = [athletes.AT['L Hand'], athletes.AT['R Hand']]
        gaps = []
        for turns in clip_turns(clap):
            world = chain(turns, links)
            gaps.append(np.linalg.norm(world[hands[0]] - world[hands[1]]))
        near, far = int(np.argmin(gaps)), int(np.argmin(gaps)) + 4
        rest = at(sit, 0)
        made[sex] = [rest, at(sit, .6), blend(rest, (clap['turns'][near], None)), blend(rest, (clap['turns'][far % len(gaps)], None)),
                     (acts['raise']['turns'][8], acts['raise']['places'][8]), (acts['joy']['turns'][11], acts['joy']['places'][11])]
    return made, stand


def clip_turns(clip):
    return clip['turns']


REACH = {}


def chain(turns, links):
    """只为比较两手距离而算的骨骼位置。"""
    from mathutils import Matrix, Quaternion
    world = []
    for bone in range(len(links)):
        local = Quaternion(turns[bone]).to_matrix().to_4x4()
        local.translation = REACH['offsets'][bone]
        world.append(world[links[bone]] @ local if bone else Matrix.Identity(4))
    return np.array([list(m.to_translation()) for m in world])


def main():
    people, links = street()
    REACH['offsets'] = people[-1]['offsets_']
    table, stand = poses(links)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    tilt, order = math.radians(12), np.random.default_rng(5)
    bodies = []
    for column, person in enumerate(people):
        looks = [material(person['image'], masked) for masked in (False, True)]
        for row, (turns, place) in enumerate(table[person['sex']]):
            points = athletes.skinned(person, turns, np.array([0, place[1], 0]), links, person['hips'], stand)
            yaw = order.uniform(-.45, .45)
            c, s = math.cos(yaw), math.sin(yaw)
            x, y, z = c * points[:, 0] + s * points[:, 2], points[:, 1], -s * points[:, 0] + c * points[:, 2]
            if row < 4:
                z = z - z.mean()
            # 网格放在与视线垂直的平面上，各格互不遮挡
            up = (ROWS - 1 - row) * HIGH
            mesh = bpy.data.meshes.new('p')
            mesh.from_pydata(np.stack([x + (column + .5) * WIDE, -z + up * math.sin(tilt), y + up * math.cos(tilt) + .06], 1).tolist(), [], person['faces_'].tolist())
            corner = np.empty(len(mesh.loops), int)
            mesh.loops.foreach_get('vertex_index', corner)
            uv = person['uv'][corner].copy()
            uv[:, 1] = 1 - uv[:, 1]
            mesh.uv_layers.new(name='uv').data.foreach_set('uv', uv.astype(np.float32).ravel())
            rest = person['points_']
            shirt = (rest[:, 1] > .93) & (rest[:, 1] < 1.52) & (person['uv'][:, 0] < .66)
            for name, values in (('hair', person['hair']), ('shirt', shirt)):
                mesh.attributes.new(name, 'FLOAT', 'POINT').data.foreach_set('value', values.astype(np.float32))
            mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
            mesh.materials.append(looks[0])
            body = bpy.data.objects.new('p', mesh)
            scene.collection.objects.link(body)
            bodies.append((mesh, looks))
    across, tall = len(people) * WIDE, ROWS * HIGH
    camera = bpy.data.cameras.new('c')
    camera.type, camera.ortho_scale = 'ORTHO', across
    eye = bpy.data.objects.new('c', camera)
    middle = tall / 2
    eye.location = (across / 2, middle * math.sin(tilt) - 30 * math.cos(tilt), middle * math.cos(tilt) + 30 * math.sin(tilt))
    eye.rotation_euler = (math.pi / 2 - tilt, 0, 0)
    scene.collection.objects.link(eye)
    scene.camera = eye
    # 灯塔光从前上方来，天空给一点冷色补光
    for power, turn, wide in ((2.6, (.75, .35, 0), .25), (1.1, (.9, -.7, 0), .3)):
        lamp = bpy.data.lights.new('s', 'SUN')
        lamp.energy, lamp.angle = power, wide
        sun = bpy.data.objects.new('s', lamp)
        sun.rotation_euler = turn
        scene.collection.objects.link(sun)
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (.55, .65, .9, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = .28
    scene.world = world
    scene.render.engine = 'CYCLES'
    scene.cycles.samples, scene.cycles.use_denoising = 48, False
    scene.cycles.transparent_max_bounces = 12
    scene.render.film_transparent = True
    scene.view_settings.view_transform = 'Standard'
    scene.render.resolution_x, scene.render.resolution_y = len(people) * CELL[0], ROWS * CELL[1]
    scene.render.image_settings.file_format, scene.render.image_settings.color_mode = 'PNG', 'RGBA'
    for name, which in (('crowd', 0), ('crowd-mask', 1)):
        for mesh, looks in bodies:
            mesh.materials[0] = looks[which]
        if which:
            scene.cycles.samples = 16
            world.node_tree.nodes['Background'].inputs[1].default_value = 0
        path = os.path.join(OUT, name + '.png')
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        image = bpy.data.images.load(path)
        wide, high = image.size
        data = np.empty(wide * high * 4, np.float32)
        image.pixels.foreach_get(data)
        data = data.reshape(high, wide, 4)[::-1].copy()
        if which:
            data[..., 3] = 1
        else:       # 透明处填上附近颜色，缩小时边缘不发黑
            solid = data[..., 3:] > .5
            near = athletes.blur(data[..., :3] * solid, 3) / np.maximum(athletes.blur(solid.astype(np.float32), 3), 1e-3)
            data[..., :3] = np.where(solid, data[..., :3], near)
        kit.save(data, os.path.join(OUT, name + '.webp'), 80 if which else 86)
        print('图块', name, wide, high)


main()
