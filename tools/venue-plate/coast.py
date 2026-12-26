"""隔海相望的城市：堤岸、滨海路、入城大道，楼群从岸边到远处逐层升高。只作背景，不导出几何。"""
import math, random
import bpy
from stage import P
import outdoor


def far_light(s, o):
    """背景图出图时会关掉场所自己的灯，对岸的灯要跟着对岸走。"""
    s.lamps.objects.unlink(o); s.far.objects.link(o); o.visible_glossy = False; return o  # 水里只映灯泡，不映光源球


def land(s, name, edge, back, y, color, x0=-1500, x1=1500, step=10):
    """沿岸线铺地：前缘跟着 edge(x) 走，后缘在 back。"""
    xs = [x0 + step * i for i in range(int((x1 - x0) / step) + 1)]; co = [tuple(P(x, y, z)) for x in xs for z in (edge(x), back)]
    me = bpy.data.meshes.new(name); me.from_pydata(co, [], [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(xs) - 1)]); return s.add(bpy.data.objects.new(name, me), color, 0, s.far, smooth=False)


def city(s, edge, axis=0, road=30, sea=-5.9, y=-.12, seed=5, power=1.5, calm=.36, gloom=.34):
    """edge(x) 给出岸线的 z；axis、road 是入城大道的中线与宽度，与桥面对齐。"""
    r = random.Random(seed); far = s.far; stone = s.mat('堤石', '#6d675d', tex='brushed_concrete', scale=4, tint=.6); pave = s.mat('滨海铺装', '#57524a', tex='brushed_concrete', scale=3, tint=.7); tar = s.mat('对岸路面', '#2c2d30', tex='asphalt_02', scale=5, tint=.7); lawn = s.mat('对岸绿地', '#1f2a1a', .9); post = s.mat('灯杆', '#1b2024', .4, .6); bulb = s.glow('岸灯', '#ffc987', 15); cool = s.glow('岸灯冷', '#e8f0ff', 14)
    land(s, '城区地面', lambda x: edge(x) - 46, -3200, y - .02, lawn); land(s, '滨海步道', edge, -900, y - .06, pave); land(s, '滨海路', lambda x: edge(x) - 21, -900, y - .04, tar); land(s, '人行道', lambda x: edge(x) - 38, -900, y - .03, pave)
    xs = [axis - 760 + 8 * i for i in range(191)]; clear = lambda x, m: abs(x - axis) > road / 2 + m
    turn = lambda x: math.atan2(edge(x - 4) - edge(x + 4), 8)
    for x in xs:  # 堤岸逐段顺着岸线：墙身、压顶、栏杆
        a = turn(x); s.box(stone, x, (sea + y) / 2, edge(x) - .6, 8.3, y - sea + 1, 1.4, a, 0, far)
        if clear(x, 4): s.box(stone, x, y + .25, edge(x) - .5, 8.3, .5, 1.7, a, 0, far); s.boxes(post, [(x, y + 1.15, edge(x) - .5, 8.3, .07, .07)], a, far); s.boxes(post, [(x + d, y + .8, edge(x) - .5, .07, .8, .07) for d in (-3, -1, 1, 3)], 0, far)
    s.box(tar, axis, y + .02, edge(axis) - 470, road, .06, 940, bevel=0, where=far)
    line = s.mat('对岸标线', '#c9c8bd', .6); s.boxes(line, [(axis + d, y + .06, edge(axis) - 6 - 9 * i, .22, .02, 4) for i in range(60) for d in (-9, -4.5, 4.5, 9)], 0, far); s.boxes(line, [(axis, y + .06, edge(axis) - 300, .3, .02, 600)], 0, far)
    # 灯：滨海路一排、入城大道两排，近处用真灯照亮地面
    for i, x in enumerate(range(-560, 561, 21)):
        x += axis + r.uniform(-4, 4); z = edge(x) - 9
        if not clear(x, 5): continue
        s.box(post, x, y + 2.9, z, .16, 5.8, .16, bevel=0, where=far); s.box(bulb, x, y + 5.9, z, .75, .3, .75, bevel=0, where=far)
        if abs(x - axis) < 430: far_light(s, s.point((x, y + 5.3, z + .6), 210, '#ffcb94', .3)); far_light(s, s.point((x + 10, y + 7.5, edge(x + 10) - 31), 190, '#ffc388', .3))
        s.box(bulb, x + 10, y + 8.2, edge(x + 10) - 31, 1, .25, .6, bevel=0, where=far)
    for i in range(26):
        z = edge(axis) - 14 - 26 * i
        for side in (-1, 1):
            x = axis + side * (road / 2 + 1.2); s.box(post, x, y + 4.4, z, .2, 8.8, .2, bevel=0, where=far); s.box(bulb, x - side * 1.4, y + 8.9, z, 1.5, .22, .5, bevel=0, where=far)
            if i < 12: far_light(s, s.point((x - side * 2, y + 8.2, z), 330, '#ffb469', .3))
    # 行道树
    outdoor.shade_trees(s, 1, []); trees = s.made['树0']
    for i, x in enumerate(range(-520, 521, 13)):
        x += axis + r.uniform(-2, 2)
        if not clear(x, 7): continue
        for dz in (15, 41):
            k = r.uniform(6.5, 9.5); kind = r.randrange(2)
            for t in trees:
                root, tag = t, ''
                while root: tag += root.name; root = root.parent
                if f'tree_{kind}' not in tag: continue
                from mathutils import Matrix
                o = bpy.data.objects.new('岸树', t.data); o.matrix_world = Matrix.Translation(P(x, y, edge(x) - dz)) @ Matrix.Rotation(r.random() * 6.28, 4, 'Z') @ Matrix.Scale(k, 4) @ t.matrix_world; far.objects.link(o)
    # 路上的车灯：朝向看过来的是白灯，离开的是红灯
    white, red = s.glow('远车头灯', '#fff0d2', 20), s.glow('远车尾灯', '#ff2a14', 12)
    for i in range(46):
        z = edge(axis) - r.uniform(20, 700); lane = r.choice((3.2, 7, 11)); away = r.random() < .5; x = axis + lane * (1 if away else -1); s.boxes(red if away else white, [(x - .65, y + .8, z, .34, .22, .2), (x + .65, y + .8, z, .34, .22, .2)], 0, far)
    for i in range(60):
        x = axis + r.uniform(-520, 520)
        if clear(x, 6): s.boxes(r.choice((white, red)), [(x, y + .8, edge(x) - r.choice((25, 34)), .5, .22, .4)], 0, far)
    # 临街第一排：有窗洞和檐口的低层楼
    walls = [s.mat('岸楼' + c, c, tex='painted_plaster_wall', scale=3, tint=.85) for c in ('#6b6259', '#3f4247', '#7a756c', '#4b4f55', '#5b4a40', '#2f353c')]; solid = s.solid; s.solid = far; x = axis - 470; shops = [outdoor.room(s, '岸店' + c, c, k) for c, k in (('#ffd0a0', 1.1), ('#ffb873', 1), ('#f0e6d4', .8), ('#ff9c5a', .8))]
    while x < axis + 470:
        w = r.uniform(17, 34); c = x + w / 2; x += w + r.uniform(4, 11)
        if not clear(c, w / 2 + 5): continue
        d = r.uniform(15, 22); outdoor.block(s, c, edge(c) - 49 - d / 2, w, r.choice((11, 14, 17, 21, 26, 32, 38)), d, r.choice(walls), lit=r.uniform(.10, .34), ground=y, seed=r.randrange(9999), shop=True, yaw=turn(c), glow=.6)
        a = turn(c); u = -w / 2 + 1.4
        while u < w / 2 - 4:  # 底层店面：一间间亮着，少数打烊
            wide = min(r.uniform(4, 7.5), w / 2 - 1 - u); mid = u + wide / 2; u += wide + .7
            if r.random() < .8: s.box(shops[r.randrange(4)], c + mid * math.cos(a), y + 1.75, edge(c) - 48.9 - mid * math.sin(a), wide, 2.7, .1, a, 0)
    s.solid = solid
    # 街灯把堤岸和楼面下半截映暖
    for x in range(-420, 421, 60):
        if clear(axis + x, 12): far_light(s, s.area((axis + x, y + 9, edge(axis + x) - 26), (axis + x, y + 9, edge(axis + x) - 60), (56, 3), 330, '#ffc790')); far_light(s, s.area((axis + x, y + 3, edge(axis + x) + 9), (axis + x, y - 3, edge(axis + x)), (56, 1.5), 110, '#ffc790'))
    # 后排：越往里越高，桥轴两侧各有一处高点，天际线有起伏，上方留出天空
    lots, peak = [], lambda x: .42 + .58 * max(math.exp(-((x - axis - 150) / 120) ** 2), .86 * math.exp(-((x - axis + 230) / 150) ** 2), .6 * math.exp(-((x - axis - 560) / 170) ** 2), .55 * math.exp(-((x - axis + 640) / 180) ** 2))
    for depth, tall, gap in ((95, 34, 9), (140, 46, 10), (205, 60, 12), (290, 78, 14), (400, 96, 18), (540, 118, 24), (720, 140, 34), (960, 168, 46)):
        x = axis - 420 - depth * 1.15
        while x < axis + 420 + depth * 1.15:
            w = r.uniform(18, 36); c = x + w / 2; x += w + r.uniform(.4, 1.6) * gap; z = edge(max(axis - 700, min(axis + 700, c))) - depth - r.uniform(0, 22)
            if abs(c - axis) < road / 2 + w / 2 + 5: continue
            spot = axis + (c - axis) * 420 / (420 + depth * .5); h = tall * peak(spot) * r.uniform(.42, 1) + 9; d = r.uniform(16, 30); a = turn(max(-700, min(700, c))) * .6
            lots.append((c, z, w, d, h, a))
            if h > 40 and r.random() < .55: lots.append((c, z, w * .7, d * .7, h * r.uniform(1.10, 1.22), a))
            elif r.random() < .6: lots.append((c + w * .15, z, w * .3, d * .4, h + 3.2, a))
    s.city(centre=(axis, 0, -200), far=2300, ground=y, power=power, floor=False, haze=calm, lamps=gloom, lots=lots, fine=1)
    # 楼后的山脊，与城市总览里的山同向：主峰偏右
    ridge = s.glow('山脊', (.020, .028, .048), power * calm * 1.5); co, n = [], 160
    for i in range(n + 1):
        x = axis - 3600 + 7200 * i / n; h = 60 + 175 * math.exp(-((x - axis - 520) / 620) ** 2) + 95 * math.exp(-((x - axis + 1500) / 700) ** 2) + 9 * math.sin(x / 170) + 6 * math.sin(x / 71 + 1); co += [tuple(P(x, y, -2900)), tuple(P(x, h, -2900))]
    me = bpy.data.meshes.new('山脊'); me.from_pydata(co, [], [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)]); s.add(bpy.data.objects.new('山脊', me), ridge, 0, far, smooth=False)
    s.boxes(s.glow('山灯', '#ffc27c', 5), [(x, h, -2890, 3.4, 3.4, 3.4) for x, h in ((axis + 520 + r.gauss(0, 420), r.uniform(30, 150)) for _ in range(70))], 0, far)
