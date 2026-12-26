"""把 Rocketbox 人物（MIT 许可）转成漫游行人素材。

用法：blender -b --factory-startup -P people.py -- 素材目录 输出目录
素材目录含 av/人物名/*.fbx 和 anim/动作名.fbx。输出 people.bin、people.json 和每人两张贴图。
环境变量 SET=staff 时改为转换室内用的工装人物与坐姿、干活动作，输出文件以 staff 开头。

坐标统一换成 three.js 的习惯：y 朝上，人物面朝 +z，单位米。动作只保存骨骼相对父级的旋转，
同性别人物共用；网页按每个人的骨骼长度还原姿势。
"""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
WOMEN = ['Business_Female_01', 'Business_Female_02', 'Business_Female_04', 'Female_Adult_04', 'Female_Adult_05',
         'Female_Adult_06', 'Female_Adult_07', 'Female_Adult_09', 'Female_Adult_14']
MEN = ['Business_Male_01', 'Business_Male_02', 'Business_Male_05', 'Male_Adult_02', 'Male_Adult_03', 'Male_Adult_04',
       'Male_Adult_07', 'Male_Adult_10', 'Male_Adult_12', 'Male_Adult_18', 'Male_Adult_20']
STAFF = os.environ.get('SET') == 'staff'
PREFIX = 'staff' if STAFF else 'people'
if STAFF:
    WOMEN = ['Construction_Female_01', 'Chef_Female_01']
    MEN = ['Construction_Male_02', 'Construction_Male_03', 'Construction_Male_05', 'Delivery_Male_01', 'Security_Male_01']
if os.environ.get('PEOPLE'):          # 只转换指定人物，调试用
    only = os.environ['PEOPLE'].split(',')
    WOMEN, MEN = [n for n in WOMEN if n in only], [n for n in MEN if n in only]
# 动作：[文件名后缀, 用途, 帧率, 起始秒, 秒数]；走路取整段，其余截取一段做首尾衔接
WALKS = ['walk_neutral', 'walk_neutral_02', 'walk_slow_01', 'walk_fast_01']
IDLES = [('idle_neutral_01', 'stand'), ('idle_look_around_01', 'stand'), ('idle_waiting_01', 'stand'),
         ('gestic_talk_neutral_01', 'talk'), ('gestic_talk_relaxed_01', 'talk'), ('gestic_listen_neutral_01', 'listen'),
         ('gestic_listen_relaxed_01', 'listen'), ('gestic_laugh_low', 'listen'), ('cell_phone_textmessage', 'phone')]
if STAFF:
    WALKS = []
    IDLES = [('sit_chair_idle_neutral_01', 'sit'), ('sit_chair_idle_look_around', 'sit'), ('sit_table_idle_neutral_01', 'desk'),
             ('sit_table_idle_relaxed_01', 'desk'), ('work_mid', 'work'), ('work_table', 'work'), ('documents_idle', 'read'), ('drink_idle', 'drink')]
LEVELS = [1, .26, .062]       # 三档精度保留的三角面比例
SIDES = [side + ' ' + name for side in 'LR' for name in
         ['Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger0', 'Finger01', 'Finger1', 'Finger11', 'Finger2', 'Finger21',
          'Finger3', 'Finger31', 'Finger4', 'Finger41', 'Thigh', 'Calf', 'Foot', 'Toe0']]
BONES = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + SIDES
# 贴图合并后的位置：[左, 上, 宽, 高]，身体占左侧三分之二，头和头发各占右侧一半
ATLAS = {'body': (0, 0, 2 / 3, 1), 'head': (2 / 3, 0, 1 / 3, .5), 'opacity': (2 / 3, .5, 1 / 3, .5)}
if STAFF:   # 这批人物没有单独的头发贴图，右下角改放安全帽和随身工具
    ATLAS = {'body': (0, 0, 2 / 3, 1), 'head': (2 / 3, 0, 1 / 3, .5), 'helmet': (2 / 3, .5, 1 / 6, .5), 'tools': (5 / 6, .5, 1 / 6, .5),
             'equipment': (5 / 6, .5, 1 / 6, .5)}
UP = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))


KINDS = {*ATLAS, 'opacity'}


def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=path)
    return next(o for o in bpy.data.objects if o.type == 'ARMATURE')


def rigid(matrix):
    """去掉缩放，只留旋转和以米为单位的位置。"""
    place, turn, _ = matrix.decompose()
    return Matrix.Translation(place) @ turn.to_matrix().to_4x4()


def frame_pose(rig, rest=False):
    """返回根节点和各骨骼的世界矩阵。"""
    world = UP @ rig.matrix_world
    if rest:
        return [rigid(world)] + [rigid(world @ rig.data.bones['Bip01 ' + name].matrix_local) for name in BONES]
    return [rigid(world)] + [rigid(world @ rig.pose.bones['Bip01 ' + name].matrix) for name in BONES]


def parents(rig):
    index = {name: i + 1 for i, name in enumerate(BONES)}
    result = [-1]
    for name in BONES:
        bone = rig.data.bones['Bip01 ' + name].parent
        while bone and bone.name[6:] not in index:
            bone = bone.parent
        result.append(index[bone.name[6:]] if bone else 0)
    return result


def local(pose, links):
    return [pose[0]] + [pose[links[i]].inverted() @ pose[i] for i in range(1, len(pose))]


def read_clip(name, walking):
    rig = load(os.path.join(SOURCE, 'anim', name + '.fbx'))
    scene, links = bpy.context.scene, parents(rig)
    action = rig.animation_data.action
    first, last = (int(round(v)) for v in action.frame_range)
    step = 1 if walking else 3
    blend = 5 if walking else 10
    frames = list(range(first, last + 1, step))
    if not walking:
        frames = frames[:120 + blend]
    turns, places = [], []
    for frame in frames:
        scene.frame_set(frame)
        pose = local(frame_pose(rig), links)
        turns.append([list(m.to_quaternion()) for m in pose])
        places.append(list(pose[0].to_translation()))
    turns, places = np.array(turns), np.array(places)
    # 相邻帧四元数取同一半球，插值才不会绕远
    for i in range(1, len(turns)):
        flip = np.sum(turns[i] * turns[i - 1], axis=-1) < 0
        turns[i][flip] *= -1
    speed, heading = 0., 0.
    if walking:
        travel = places[-1] - places[0]
        speed = math.hypot(travel[0], travel[2]) / ((len(frames) - 1) / 30)
        heading = math.atan2(travel[0], travel[2])
        ramp = np.linspace(0, 1, len(frames))[:, None]
        places[:, [0, 2]] -= ramp * travel[[0, 2]]
        count = len(frames) - 1                    # 末帧与首帧同相
        weight = np.zeros(count)
        weight[-blend:] = np.arange(1, blend + 1) / (blend + 1)
        for i in range(count - blend, count):      # 首尾姿势略有出入，末尾几帧渐渐靠向首帧
            target, k = turns[0].copy(), weight[i]
            target[np.sum(target * turns[-1], axis=-1) < 0] *= -1
            turns[i] += (target - turns[-1]) * k
            places[i] += (places[0] - places[-1]) * k
        turns, places = turns[:count], places[:count]
    else:
        count = len(frames) - blend
        for i in range(blend):                     # 末段与开头之前的一段交叉淡化
            k, at = (i + 1) / (blend + 1), count + i
            other = turns[at].copy()
            other[np.sum(other * turns[i], axis=-1) < 0] *= -1
            turns[i] = other * (1 - k) + turns[i] * k
            places[i] = places[at] * (1 - k) + places[i] * k
        turns, places = turns[:count], places[:count]
    turns /= np.linalg.norm(turns, axis=-1, keepdims=True)
    places[:, [0, 2]] -= places[:, [0, 2]].mean(axis=0)
    return {'turns': turns, 'places': places, 'fps': 30 / step, 'speed': speed, 'heading': heading}


def mesh_level(source, keep, rig_names):
    bpy.ops.object.select_all(action='DESELECT')
    copy = source.copy()
    copy.data = source.data.copy()
    bpy.context.collection.objects.link(copy)
    copy.modifiers.clear()
    if keep < 1:
        shrink = copy.modifiers.new('shrink', 'DECIMATE')
        shrink.ratio = keep
        shrink.use_collapse_triangulate = True
    graph = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(copy.evaluated_get(graph), depsgraph=graph)
    mesh.calc_loop_triangles()
    world = np.array(UP @ source.matrix_world)
    count = len(mesh.vertices)
    points = np.empty(count * 3)
    mesh.vertices.foreach_get('co', points)
    points = points.reshape(-1, 3) @ world[:3, :3].T + world[:3, 3]
    corners = len(mesh.loops)
    owner = np.empty(corners, int)
    mesh.loops.foreach_get('vertex_index', owner)
    normals = np.empty(corners * 3)
    mesh.corner_normals.foreach_get('vector', normals)
    normals = normals.reshape(-1, 3) @ world[:3, :3].T
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-9)
    uv = np.empty(corners * 2)
    mesh.uv_layers[0].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    triangles = np.empty(len(mesh.loop_triangles) * 3, int)
    mesh.loop_triangles.foreach_get('loops', triangles)
    slot = np.empty(len(mesh.loop_triangles), int)
    mesh.loop_triangles.foreach_get('material_index', slot)
    kinds = [next((part for part in material.name.split('.')[0].split('_') if part in KINDS), '') for material in source.data.materials]
    # 单独的眼镜片没有图集位置，去掉
    worn = np.array([name in ATLAS for name in kinds])[slot]
    triangles, slot = triangles.reshape(-1, 3)[worn].ravel(), slot[worn]
    kind = np.zeros(corners, int)
    kind[triangles.reshape(-1, 3)] = slot[:, None]
    spill = (uv < -.002).any() or (uv > 1.002).any()
    uv = uv - np.floor(uv) if spill else np.clip(uv, 0, 1)
    placed = np.empty_like(uv)
    for i, name in enumerate(kinds):
        if name not in ATLAS:
            continue
        left, top, wide, high = ATLAS[name]
        rows = kind == i
        placed[rows, 0] = left + uv[rows, 0] * wide
        placed[rows, 1] = top + (1 - uv[rows, 1]) * high
    joints, weights = np.zeros((count, 4), np.uint8), np.zeros((count, 4))
    groups = [rig_names[group.name] for group in source.vertex_groups]
    for vertex in mesh.vertices:
        total = {}
        for item in vertex.groups:
            bone = groups[item.group]
            total[bone] = total.get(bone, 0) + item.weight
        for k, (bone, weight) in enumerate(sorted(total.items(), key=lambda pair: -pair[1])[:4]):
            joints[vertex.index, k], weights[vertex.index, k] = bone, weight
    weights /= np.maximum(weights.sum(axis=1, keepdims=True), 1e-9)
    bytes4 = np.round(weights * 255).astype(int)
    bytes4[:, 0] += 255 - bytes4.sum(axis=1)
    assert np.abs(points).max() < 2, '人物超出顶点量化范围'
    pack = np.concatenate([np.round(points[owner] / 2 * 32767), np.zeros((corners, 1)), np.round(normals * 127),
                           (kind == [*kinds, 'opacity'].index('opacity'))[:, None] * 127, np.round(placed * 65535), joints[owner], bytes4[owner]], axis=1).astype(int)
    unique, inverse = np.unique(pack, axis=0, return_inverse=True)
    index = inverse.reshape(-1)[triangles].astype(np.uint16)
    assert len(unique) < 65536
    parts = [unique[:, 0:4].astype(np.int16), unique[:, 4:8].astype(np.int8), unique[:, 8:10].astype(np.uint16),
             unique[:, 10:14].astype(np.uint8), unique[:, 14:18].astype(np.uint8), index]
    return parts, len(unique), len(index), spill, kinds


def pixels(path, size):
    """读一张贴图并缩到指定边长，第一行在图片上方。"""
    image = bpy.data.images.load(path)
    wide, high = image.size
    if wide != high:  # 个别头发贴图是长方形
        image.scale(size, size)
        wide = high = size
    data = np.empty(wide * high * 4, np.float32)
    image.pixels.foreach_get(data)
    bpy.data.images.remove(image)
    data = data.reshape(high, wide, 4)[::-1]
    step = wide // size
    return data.reshape(size, step, size, step, 4).mean(axis=(1, 3))


def save(data, path, quality):
    high, wide = data.shape[:2]
    image = bpy.data.images.new('atlas', wide, high, alpha=True)
    image.alpha_mode = 'CHANNEL_PACKED'
    image.pixels.foreach_set(data[::-1].astype(np.float32).ravel())
    image.file_format = 'WEBP'
    image.save(filepath=path, quality=quality)
    bpy.data.images.remove(image)


def textures(name, number):
    """身体、头、头发合成一张；法线只有身体有内容，尺寸减半。"""
    folder = os.path.join(SOURCE, 'av', name)
    find = lambda tail: next((os.path.join(folder, f) for f in sorted(os.listdir(folder)) if f.endswith(tail) and 'glasses' not in f), None)
    color = np.zeros((1024, 1536, 4), np.float32)
    color[..., 3] = 1
    color[:, :1024, :3] = pixels(find('_body_color.tga'), 1024)[..., :3]
    color[:512, 1024:, :3] = pixels(find('_head_color.tga') or find('_head_color_a.tga'), 512)[..., :3]
    if find('_opacity_color.tga'):
        color[512:, 1024:] = pixels(find('_opacity_color.tga'), 512)
    if STAFF:
        for kind, left in (('helmet', 1024), ('tools', 1280), ('equipment', 1280)):
            if find(f'_{kind}_color.tga'):
                color[512:, left:left + 256, :3] = pixels(find(f'_{kind}_color.tga'), 512).reshape(512, 256, 2, 4).mean(axis=2)[..., :3]
    normal = np.ones((512, 768, 4), np.float32)
    normal[..., :2] = .5
    normal[:, :512, :3] = pixels(find('_body_normal.tga'), 512)[..., :3]
    save(color, os.path.join(OUT, f'{PREFIX}-{number:02}.webp'), 82)
    save(normal, os.path.join(OUT, f'{PREFIX}-{number:02}-n.webp'), 84)


os.makedirs(OUT, exist_ok=True)
blob, offset = [], 0


def write(array):
    global offset
    data = array.tobytes()
    data += b'\0' * (-len(data) % 4)
    blob.append(data)
    at = offset
    offset += len(data)
    return at


def convert():
    people, links = [], None
    for sex, names in (('f', WOMEN), ('m', MEN)):
        for name in names:
            rig = load(os.path.join(SOURCE, 'av', name, name + '.fbx'))
            links = parents(rig)
            rest = frame_pose(rig, rest=True)
            index = {bone: i + 1 for i, bone in enumerate(BONES)}
            chain = {}
            for bone in rig.data.bones:
                at = bone
                while at and at.name[6:] not in index:
                    at = at.parent
                chain[bone.name] = index[at.name[6:]] if at else 0
            chain['Bip01'] = 0
            body = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.polygons))
            levels = []
            for keep in LEVELS:
                parts, vertices, indices, spill, kinds = mesh_level(body, keep, chain)
                levels.append({'at': [write(part) for part in parts], 'vertices': vertices, 'indices': indices})
            inverse = np.array([np.array(m.inverted())[:3] for m in rest], np.float32)
            offsets = np.array([list(m.to_translation()) for m in local(rest, links)], np.float32)
            textures(name, len(people))
            people.append({'name': name, 'sex': sex, 'levels': levels, 'inverse': write(inverse), 'offsets': write(offsets),
                           'hips': round(rest[0].to_translation()[1], 4)})
            print('人物', name, [(level['vertices'], level['indices'] // 3) for level in levels], '贴图越界' if spill else '', kinds, flush=True)

    clips = []
    for sex in 'fm':
        for name, use in [(item, 'walk') for item in WALKS] + IDLES:
            clip = read_clip(sex + '_' + name, use == 'walk')
            turns = clip['turns'][..., [1, 2, 3, 0]]
            clips.append({'name': name, 'sex': sex, 'use': use, 'fps': clip['fps'], 'frames': len(turns), 'speed': round(clip['speed'], 3),
                          'heading': round(clip['heading'], 4), 'turns': write(np.round(turns * 32767).astype(np.int16)),
                          'places': write(clip['places'].astype(np.float32))})
            print('动作', sex, name, len(turns), '帧 步速', round(clip['speed'], 2), '朝向', round(clip['heading'], 2), flush=True)

    with open(os.path.join(OUT, PREFIX + '.bin'), 'wb') as file:
        file.write(b''.join(blob))
    with open(os.path.join(OUT, PREFIX + '.json'), 'w') as file:
        json.dump({'bones': len(BONES) + 1, 'parents': links, 'people': people, 'clips': clips}, file, separators=(',', ':'))
    print('体积', offset)


if __name__ == '__main__':
    convert()
