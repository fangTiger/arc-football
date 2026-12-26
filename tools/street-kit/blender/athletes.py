"""把 Rocketbox 的两名足球运动员（MIT 许可）转成比赛场球员素材。

用法：blender -b --factory-startup -P athletes.py -- 素材目录 输出目录 [预览目录]
素材目录含 av/Sports_Male_02、av/Sports_Male_03、提供脸部贴图的其他男性人物，以及 anim/*.fbx。
输出 players.bin、players.json（格式与 people 相同）、每人一张队服分区图和法线、一张头部合集。

队服分区图：红 = 面料褶皱或皮肤、鞋的明暗，绿 = 皮肤，蓝 = 辅色镶边。原图上的虚构商标和号码全部去掉。
踢球、扑救、门将准备没有现成动作，由站姿逐关节摆出关键姿势再插值。
"""
import json
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import people as kit  # noqa: E402

SOURCE, OUT = kit.SOURCE, kit.OUT
AFTER = sys.argv[sys.argv.index('--') + 3:]
BODIES = ['Sports_Male_02', 'Sports_Male_03']
# 头部贴图布局通用。第 0 张给长发球员，其余给短发球员
FACES = ['Sports_Male_03', 'Sports_Male_02', 'Business_Male_05', 'Male_Adult_02', 'Male_Adult_04', 'Male_Adult_12', 'Male_Adult_20', 'Male_Adult_10']
LEVELS = [1, .3]
FACE = 512
CLIPS = [('walk_neutral', 'walk', True), ('run_slow_01', 'jog', True), ('run_neutral_01', 'run', True), ('run_fast_01', 'sprint', True),
         ('idle_neutral_01', 'stand', False), ('idle_waiting_01', 'stand', False), ('cheer_01', 'cheer', False), ('cheer_03', 'cheer', False),
         ('cheer_04', 'cheer', False), ('cheer_05', 'cheer', False), ('claphands_01', 'clap', False), ('sit_chair_idle_neutral_01', 'sit', False)]
NAMES = ['Root'] + kit.BONES
AT = {name: i for i, name in enumerate(NAMES)}


def turn(axis, degrees):
    x, y, z = axis
    a = math.radians(degrees)
    c, s = math.cos(a), math.sin(a)
    return np.array([[c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s],
                     [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s],
                     [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)]])


X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def children(links):
    """每根骨骼连同它以下的全部骨骼。"""
    below = [{i} for i in range(len(links))]
    for i in range(len(links) - 1, 0, -1):
        below[links[i]] |= below[i]
    return [sorted(group) for group in below]


def shape(base, below, moves, height=None, place=(0, 0)):
    """从基础姿势出发逐关节转动。moves：[(骨骼, 轴, 角度)]，按顺序执行，轴为世界方向。

    height 为空时让最低的脚踩在地上，否则根节点抬到指定高度。"""
    pose = base.copy()
    for bone, axis, degrees in moves:
        spin, pivot = turn(axis, degrees), pose[AT[bone], :3, 3].copy()
        for i in below[AT[bone]]:
            pose[i, :3, 3] = spin @ (pose[i, :3, 3] - pivot) + pivot
            pose[i, :3, :3] = spin @ pose[i, :3, :3]
    if height is None:
        toes = [AT[side + ' Toe0'] for side in 'LR']
        drop = base[toes, 1, 3].min() - pose[toes, 1, 3].min()
    else:
        drop = height - pose[AT['Pelvis'], 1, 3]
    pose[:, 1, 3] += drop
    pose[:, 0, 3] += place[0]
    pose[:, 2, 3] += place[1]
    return pose


def legs(lt, lc, rt, rc, spread=0):
    """左右大腿、小腿的前后摆角。大腿正值向前抬，小腿正值向后屈。"""
    moves = []
    for side, thigh, calf, out in (('L', lt, lc, spread), ('R', rt, rc, -spread)):
        moves += [(f'{side} Thigh', X, -thigh), (f'{side} Calf', X, calf), (f'{side} Thigh', Z, out)]
    return moves


def arms(lx, lz, lf, rx, rz, rf):
    """上臂前抬、外展和前臂屈肘。"""
    moves = []
    for side, front, out, bend, sign in (('L', lx, lz, lf, 1), ('R', rx, rz, rf, -1)):
        moves += [(f'{side} UpperArm', X, -front), (f'{side} UpperArm', Z, sign * out), (f'{side} Forearm', X, -bend)]
    return moves


def authored(base, below):
    """自制动作：名称、用途、各关键时刻（秒）的姿势。"""
    made = [('kick', 'kick', [
        (0, shape(base, below, [('Spine', X, 6), ('Spine', Y, -18)] + legs(10, 14, -34, 78) + arms(20, 58, 20, -30, 24, 30))),
        (.12, shape(base, below, [('Spine', X, 10), ('Spine', Y, 14)] + legs(4, 18, 30, 16) + arms(34, 66, 24, -44, 30, 26))),
        (.26, shape(base, below, [('Spine', X, 2), ('Spine', Y, 26)] + legs(0, 8, 82, 10) + arms(46, 46, 34, -52, 34, 20))),
        (.46, shape(base, below, [('Spine', X, 6), ('Spine', Y, 12)] + legs(-8, 16, 46, 48) + arms(26, 34, 40, -18, 26, 34))),
        (.72, shape(base, below, [('Spine', X, 8)] + legs(-4, 12, 14, 26) + arms(6, 18, 36, 8, 18, 36))),
        (.95, shape(base, below, [('Spine', X, 4)] + legs(4, 8, 2, 8) + arms(2, 10, 24, 2, 10, 24)))])]
    ready = [('Spine', X, 24), ('Neck', X, -20)]
    made.append(('ready', 'ready', [
        (0, shape(base, below, ready + legs(42, 66, 42, 66, 15) + arms(34, 34, 46, 34, 34, 46))),
        (.45, shape(base, below, ready + legs(50, 78, 50, 78, 17) + arms(38, 38, 52, 38, 38, 52))),
        (.9, shape(base, below, ready + legs(42, 66, 42, 66, 15) + arms(34, 34, 46, 34, 34, 46)))]))
    up = lambda out, bend: [('L UpperArm', Z, out), ('R UpperArm', Z, -out), ('L Forearm', Z, bend), ('R Forearm', Z, -bend)]
    crouch, air = legs(34, 62, 34, 62, 5), legs(4, 26, -6, 40, 6)
    hop = float(base[AT['Pelvis'], 1, 3])
    made.append(('joy', 'joy', [
        (0, shape(base, below, [('Spine', X, 14)] + crouch + up(96, 40))),
        (.18, shape(base, below, [('Spine', X, -4), ('Neck', X, -10)] + air + up(150, 8), height=hop + .10)),
        (.36, shape(base, below, [('Spine', X, -6), ('Neck', X, -12)] + air + up(156, 4), height=hop + .26)),
        (.54, shape(base, below, [('Spine', X, 2)] + legs(8, 18, 4, 14, 5) + up(146, 12), height=hop + .06)),
        (.72, shape(base, below, [('Spine', X, 14)] + crouch + up(96, 40)))]))
    made.append(('raise', 'raise', [
        (0, shape(base, below, [('Neck', X, -8)] + legs(2, 4, 2, 4, 4) + up(140, 14))),
        (.35, shape(base, below, [('Neck', X, -8), ('Spine', Z, 4)] + legs(6, 12, 2, 4, 4) + up(156, 2))),
        (.7, shape(base, below, [('Neck', X, -8), ('Spine', Z, -4)] + legs(2, 4, 6, 12, 4) + up(150, 10))),
        (1.05, shape(base, below, [('Neck', X, -8)] + legs(2, 4, 2, 4, 4) + up(140, 14)))]))
    for name, s in (('diveL', 1), ('diveR', -1)):   # s：扑向自己的左手边为 1
        near, far = ('L', 'R') if s > 0 else ('R', 'L')
        # 双臂一起伸向来球一侧
        reach = lambda out, bend: [(f'{near} UpperArm', Z, s * out), (f'{far} UpperArm', Z, -s * (out + 6)), (f'{near} Forearm', X, -bend), (f'{far} Forearm', X, -bend)]
        tuck = lambda n, nc, f, fc: [(f'{near} Thigh', X, -n), (f'{near} Calf', X, nc), (f'{far} Thigh', X, -f), (f'{far} Calf', X, fc)]
        made.append((name, 'dive' + name[-1], [
            (0, shape(base, below, ready + legs(46, 72, 46, 72, 14) + arms(30, 34, 50, 30, 34, 50))),
            (.16, shape(base, below, [('Root', Z, -s * 34), ('Spine', X, 14)] + tuck(40, 70, 14, 20) + reach(96, 20))),
            (.40, shape(base, below, [('Root', Z, -s * 78), ('Spine', Z, s * 8)] + tuck(30, 62, 4, 14) + reach(164, 8), height=1.12)),
            (.62, shape(base, below, [('Root', Z, -s * 92), ('Spine', Z, s * 6)] + tuck(24, 50, 8, 24) + reach(166, 10), height=.62)),
            (.80, shape(base, below, [('Root', Z, -s * 94), ('Spine', X, 6)] + tuck(34, 60, 16, 34) + reach(160, 22), height=.20)),
            (1.25, shape(base, below, [('Root', Z, -s * 92), ('Spine', X, 12)] + tuck(50, 84, 26, 48) + reach(140, 50), height=.19)),
            (1.60, shape(base, below, [('Root', Z, -s * 40), ('Spine', X, 26)] + tuck(84, 112, 40, 96) + reach(50, 20), height=.42)),
            (1.95, shape(base, below, ready + legs(40, 62, 40, 62, 12) + arms(20, 24, 40, 20, 24, 40)))]))
    return made


def slerp(a, b, k):
    b = np.where(np.sum(a * b, axis=-1, keepdims=True) < 0, -b, b)
    mixed = a * (1 - k) + b * k
    return mixed / np.linalg.norm(mixed, axis=-1, keepdims=True)


def quats(pose, links):
    """由世界矩阵得到各骨骼相对父级的四元数（w 在前）和根节点位置。"""
    from mathutils import Matrix
    made = [Matrix(m.tolist()) for m in pose]
    local = kit.local(made, links)
    return np.array([list(m.to_quaternion()) for m in local]), np.array(list(made[0].to_translation()))


def play(keys, links, fps=30):
    """关键姿势之间按三次曲线过渡，抽成 30 帧每秒。"""
    times = [t for t, _ in keys]
    solved = [quats(pose, links) for _, pose in keys]
    turns, places = [], []
    for frame in range(int(round(times[-1] * fps)) + 1):
        now = min(frame / fps, times[-1])
        k = min(max(i for i, t in enumerate(times) if t <= now + 1e-9), len(times) - 2)
        u = (now - times[k]) / (times[k + 1] - times[k])
        u = u * u * (3 - 2 * u)
        turns.append(slerp(solved[k][0], solved[k + 1][0], u))
        places.append(solved[k][1] * (1 - u) + solved[k + 1][1] * u)
    turns, places = np.array(turns), np.array(places)
    for i in range(1, len(turns)):
        turns[i][np.sum(turns[i] * turns[i - 1], axis=-1) < 0] *= -1
    return {'turns': turns, 'places': places, 'fps': fps, 'speed': 0., 'heading': 0.}


def blur(data, reach):
    """两个方向各做三次均值，近似高斯。"""
    for _ in range(3):
        for axis in (0, 1):
            pad = np.concatenate([np.take(data, range(-reach, 0), axis), data, np.take(data, range(0, reach + 1), axis)], axis)
            total = np.cumsum(pad, axis)
            size = data.shape[axis]
            data = (np.take(total, range(2 * reach, 2 * reach + size), axis) - np.concatenate([np.zeros_like(np.take(total, [0], axis)), np.take(total, range(0, size - 1), axis)], axis)) / (2 * reach + 1)
    return data


def find(name, tail):
    folder = os.path.join(SOURCE, 'av', name)
    return next((os.path.join(folder, f) for f in sorted(os.listdir(folder)) if f.endswith(tail)), None)


def kits(name, number):
    """队服分区图和法线。"""
    color = kit.pixels(find(name, '_body_color.tga'), 1024)[..., :3]
    normal = kit.pixels(find(name, '_body_normal.tga'), 1024)[..., :3]
    r, g, b = color[..., 0], color[..., 1], color[..., 2]
    light = color @ np.array([.3, .59, .11], np.float32)
    ratio = g / np.maximum(r, .02)
    skin = np.clip((r - b - .09) / .06, 0, 1) * np.clip((ratio - .48) / .08, 0, 1)
    trim = np.clip((r - g - .22) / .1, 0, 1) * np.clip((.5 - ratio) / .08, 0, 1)
    v, u = np.mgrid[0:1024, 0:1024] / 1024
    # 躯干正反面的红字是商标，不算镶边；镶边只在领口、肩缝、袖口和裤脚
    body = (u > .33) & (u < .67) & (((v > .08) & (v < .36)) | ((v > .56) & (v < .92)))
    trim[body] = 0
    skin[body | (v < .185) | ((v > .325) & (v < .555) & ((u < .26) | (u > .74)))] = 0
    boot = (v > .70) & (u > .205) & (u < .795) & ((u < .345) | (u > .655))
    skin[boot] = trim[boot] = 0
    slope = normal[..., :2] - .5
    bend = np.gradient(slope[..., 0], axis=1) - np.gradient(slope[..., 1], axis=0)
    fold = np.clip(.80 - blur(bend, 5) * 9 - blur(bend, 18) * 26, .45, 1)
    tone = light / np.maximum(blur(light * skin, 40) / np.maximum(blur(skin, 40), 1e-3), .05)
    shade = fold * (1 - skin) + np.clip(tone * .8, 0, 1) * skin
    shade[boot] = light[boot]
    out = np.ones((1024, 1024, 4), np.float32)
    out[..., 0], out[..., 1], out[..., 2] = shade, blur(skin, 1), blur(trim, 1)
    kit.save(out, os.path.join(OUT, f'player-{number}.webp'), 86)
    flat = np.ones((1024, 1024, 4), np.float32)
    flat[..., :3] = normal
    kit.save(flat, os.path.join(OUT, f'player-{number}-n.webp'), 82)


def faces():
    """头部合集：每格一张脸，最后一行右侧放长发的透明贴图。返回各人的肤色。"""
    sheet = np.ones((FACE * 2, FACE * 5, 4), np.float32)
    tones = []
    for i, name in enumerate(FACES):
        face = kit.pixels(find(name, '_head_color.tga') or find(name, '_head_color_a.tga'), FACE)[..., :3]
        row, column = divmod(i, 4)
        sheet[row * FACE:(row + 1) * FACE, column * FACE:(column + 1) * FACE, :3] = face
        # 脖子下方一块皮肤代表全身肤色
        patch = face[int(FACE * .60):int(FACE * .68), int(FACE * .40):int(FACE * .60)].reshape(-1, 3)
        tones.append([round(float(v), 4) for v in np.median(patch, axis=0)])
    sheet[:FACE, FACE * 4:] = kit.pixels(find(BODIES[1], '_opacity_color.tga'), FACE)
    kit.save(sheet, os.path.join(OUT, 'player-faces.webp'), 86)
    return tones


def skinned(person, turns, place, links, hips, stand):
    """按网页同样的算法摆出一帧，供预览检查。"""
    from mathutils import Matrix, Quaternion
    offsets, inverse = person['offsets_'], person['inverse_']
    world = []
    for bone in range(len(links)):
        local = Quaternion(turns[bone]).to_matrix().to_4x4()
        local.translation = offsets[bone]
        if bone == 0:
            local.translation = place * (hips / stand)
            world.append(local)
        else:
            world.append(world[links[bone]] @ local)
    skin = np.array([np.array(w @ Matrix([*inverse[i].tolist(), [0, 0, 0, 1]])) for i, w in enumerate(world)])
    points, joints, weights = person['points_'], person['joints_'], person['weights_'] / 255
    mix = np.einsum('vk,vkij->vij', weights, skin[joints])
    return np.einsum('vij,vj->vi', mix[:, :3, :3], points) + mix[:, :3, 3]


def preview(folder, people, clips, links, stand):
    """把每段动作的几帧并排画出来。"""
    person = people[0]
    for clip in clips:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene = bpy.context.scene
        shots = 8
        for i in range(shots):
            frame = int(i / shots * len(clip['turns']))
            points = skinned(person, clip['turns'][frame], clip['places'][frame], links, person['hips'], stand)
            c, s = math.cos(-clip['heading']), math.sin(-clip['heading'])
            x, z = c * points[:, 0] + s * points[:, 2], -s * points[:, 0] + c * points[:, 2]
            view = math.radians(35)      # 斜侧面看，前后摆动和左右张开都看得清
            x, z = math.cos(view) * x - math.sin(view) * z, math.sin(view) * x + math.cos(view) * z
            mesh = bpy.data.meshes.new('p')
            mesh.from_pydata(np.stack([x + i * 1.9, -z, points[:, 1]], 1).tolist(), [], person['faces_'].tolist())
            scene.collection.objects.link(bpy.data.objects.new('p', mesh))
        camera = bpy.data.cameras.new('c')
        camera.type, camera.ortho_scale = 'ORTHO', shots * 1.9 + .4
        eye = bpy.data.objects.new('c', camera)
        eye.location, eye.rotation_euler = ((shots - 1) * .95, -9, 1.05), (math.pi / 2, 0, 0)
        scene.collection.objects.link(eye)
        scene.camera, scene.render.engine = eye, 'BLENDER_WORKBENCH'
        scene.render.resolution_x, scene.render.resolution_y = 1500, 260
        scene.render.image_settings.file_format = 'JPEG'
        scene.render.filepath = os.path.join(folder, clip['name'] + '.jpg')
        bpy.ops.render.render(write_still=True)


def main():
    write = kit.write
    people, links = [], None
    for number, name in enumerate(BODIES):
        rig = kit.load(os.path.join(SOURCE, 'av', name, name + '.fbx'))
        links = kit.parents(rig)
        rest = kit.frame_pose(rig, rest=True)
        index = {bone: i + 1 for i, bone in enumerate(kit.BONES)}
        chain = {}
        for bone in rig.data.bones:
            at = bone
            while at and at.name[6:] not in index:
                at = at.parent
            chain[bone.name] = index[at.name[6:]] if at else 0
        chain['Bip01'] = 0
        body = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.polygons))
        levels, person = [], {'name': name, 'sex': 'm'}
        for i, keep in enumerate(LEVELS):
            parts, vertices, indices, _, kinds = kit.mesh_level(body, keep, chain)
            levels.append({'at': [write(part) for part in parts], 'vertices': vertices, 'indices': indices})
            if i == len(LEVELS) - 1:
                person.update(points_=parts[0][:, :3] / 32767 * 2, joints_=parts[3], weights_=parts[4].astype(float), faces_=parts[5].reshape(-1, 3).astype(int))
        inverse = np.array([np.array(m.inverted())[:3] for m in rest], np.float32)
        offsets = np.array([list(m.to_translation()) for m in kit.local(rest, links)], np.float32)
        person.update(levels=levels, inverse=write(inverse), offsets=write(offsets), hips=round(rest[0].to_translation()[1], 4), inverse_=inverse, offsets_=offsets)
        people.append(person)
        print('人物', name, [(level['vertices'], level['indices'] // 3) for level in levels], kinds, flush=True)

    clips = []
    for name, use, moving in CLIPS:
        clip = kit.read_clip('m_' + name, moving)
        clips.append({'name': name, 'use': use, **clip})
    # 自制动作以站姿第一帧为底，先把朝向和水平位置归零
    rig = kit.load(os.path.join(SOURCE, 'anim', 'm_idle_neutral_01.fbx'))
    bpy.context.scene.frame_set(1)
    base = np.array([np.array(m) for m in kit.frame_pose(rig)])
    base[:, 0, 3] -= base[0, 0, 3]
    base[:, 2, 3] -= base[0, 2, 3]
    below = children(links)
    for name, use, keys in authored(base, below):
        clips.append({'name': name, 'use': use, **play(keys, links)})
    stand = float(np.mean(next(clip for clip in clips if clip['use'] == 'stand')['places'][:, 1]))
    if AFTER:
        os.makedirs(AFTER[0], exist_ok=True)
        only = os.environ.get('CLIPS', '').split(',')
        preview(AFTER[0], people, [clip for clip in clips if only == [''] or clip['name'] in only], links, stand)
    saved = []
    for clip in clips:
        turns = clip['turns'][..., [1, 2, 3, 0]]
        saved.append({'name': clip['name'], 'sex': 'm', 'use': clip['use'], 'fps': clip['fps'], 'frames': len(turns), 'speed': round(clip['speed'], 3),
                      'heading': round(clip['heading'], 4), 'turns': write(np.round(turns * 32767).astype(np.int16)), 'places': write(clip['places'].astype(np.float32))})
        print('动作', clip['name'], len(turns), '帧 步速', round(clip['speed'], 2), '朝向', round(clip['heading'], 2), flush=True)
    tones = []
    if not os.environ.get('SKIP_TEXTURES'):
        for number, name in enumerate(BODIES):
            kits(name, number)
        tones = faces()
    with open(os.path.join(OUT, 'players.bin'), 'wb') as file:
        file.write(b''.join(kit.blob))
    clean = [{key: value for key, value in person.items() if not key.endswith('_')} for person in people]
    with open(os.path.join(OUT, 'players.json'), 'w') as file:
        json.dump({'bones': len(NAMES), 'parents': links, 'people': clean, 'clips': saved, 'tones': tones}, file, separators=(',', ':'))
    print('体积', kit.offset)


if __name__ == '__main__':
    main()
