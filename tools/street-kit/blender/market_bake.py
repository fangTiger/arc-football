# market.py 的后半：布局、三段烘焙与导出。由 market.py 直接执行，共用其中的名字。
# 三段互不依赖，环境变量 STAGE=stalls、gate、ground 可只做一段（三个进程同时跑更快）；STAGE=merge 合并成最终文件。
KINDS = [stalls.fruit, stalls.dimsum, stalls.grill, stalls.dessert]
NAMES = ['fruit', 'dimsum', 'grill', 'dessert', 'table']
ROWS, LEFT, RIGHT = [23., 6.6, -9.8, -26.2], [AISLE - 9.3 - 7.3 * k for k in range(5)], [AISLE + 9.3 + 7.3 * k for k in range(6)]
roll = random.Random(26)


def layout():
    """摊位、桌凳、灯串和顾客的位置，使用场地坐标（z 朝前）。"""
    placed, last = [], None
    for z in ROWS:
        for x in LEFT[::-1] + RIGHT:
            kind = roll.choice([k for k in range(4) if k != last]); last = kind
            placed.append([kind, round(x, 2), z, 0.])
    for x, z in ((-37, 16.2), (-22, 14.6), (15, 15.8), (31, 14.8), (-31, -.4), (-17, -1.8), (9, -.8), (24, -2.), (38, -.6), (-38, -17.4), (-24, -16.4), (17, -17.6), (32, -16.6)):
        placed.append([4, x, z, round(roll.uniform(-.5, .5), 2)])
    poles, strings = [], []
    for z in (15., -1.4, -17.8):
        xs = [-46.5, -28, AISLE - 5.6, AISLE + 5.6, 24, 45.4]
        poles += [[x, z, 6.6] for x in xs]
        strings += [[[a, 6.5, z], [b, 6.5, z], .9 if b - a > 12 else .4] for a, b in zip(xs, xs[1:])]
    for side in (-1, 1):
        x = AISLE + side * 5.6
        strings += [[[x, 6.5, 15.], [x, 6.5, -1.4], .8], [[x, 6.5, -1.4], [x, 6.5, -17.8], .8], [[x, 11.2, GATE_Z], [x, 6.5, 15.], 1.5]]
    # 牌楼前沿向广场撑开的一把灯伞
    for side in (-1, 1):
        for reach, z in ((13, 56.4), (33, 54.)):
            x = AISLE + side * reach
            poles.append([x, z, 7.4]); strings.append([[AISLE + side * reach * .36, 11.1, GATE_Z + 1.2], [x, 7.3, z], 1.7])
    a, b = [p for p in poles if p[1] == 56.4]
    strings.append([[a[0], 7.3, a[1]], [b[0], 7.3, b[1]], 1.3])
    # 顾客：多数面向摊位，少数在桌边和广场上站着聊天
    crowd = []
    for kind, x, z, _ in placed:
        if kind == 4:
            crowd.append([x + roll.choice([-1.9, 1.9]), z + roll.uniform(-.5, .5), roll.uniform(-3, 3)])
            continue
        for _ in range(roll.choice([0, 1, 1, 2, 2, 3])):
            crowd.append([x + roll.uniform(-2.6, 2.6), z + 2.3 + roll.uniform(1., 2.4), math.pi + roll.uniform(-.5, .5)])
        crowd.append([x + roll.uniform(-1.2, 1.2), z + .35, roll.uniform(-.3, .3)])
    for x, z in ((-9.5, 46), (-8.6, 46.6), (2, 49), (2.9, 48.4), (-15, 52), (11, 45), (-1.4, 42), (-6.8, 33), (-2.2, 29), (-5.4, 12), (-3, -3), (-6, -14), (-2, 20), (-7, 5)):
        crowd.append([x, z, roll.uniform(-3, 3)])
    trim = lambda rows: [[round(v, 2) for v in row] for row in rows]
    return dict(aisle=AISLE, gate=[AISLE, GATE_Z], stalls=placed, poles=trim(poles), strings=[[trim([s[0]])[0], trim([s[1]])[0], s[2]] for s in strings], crowd=trim(crowd))


plan = layout()
STAGE = os.environ.get('STAGE', 'all')
does = lambda name: STAGE in ('all', name)
if STAGE != 'merge':
    device()


def finish(name):
    """一段的网格先各自存盘，合并时再改写起点。"""
    open(os.path.join(OUT, f'part-{name}.bin'), 'wb').write(blob); json.dump(info['models'], open(os.path.join(OUT, f'part-{name}.json'), 'w'))
    blob.clear(); info['models'].clear()



def wipe():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)


# ---------- 摊位：一字排开，邻摊的光也照到 ----------
if does('stalls'):
    GAP = 7.2   # 竖条纹周期 0.4 的整数倍，条纹落点一致
    lows, molds, high = [], [], []
    for k, make in enumerate([*KINDS, stalls.table]):
        p, low, bits = make((k * GAP, 0, 0))
        lows.append(p.build(k)); high += bits
        if low:
            molds.append(low.build(k + 10))
    for k in range(12):
        lamp(-3 + k * 3.4, -6.2, 6.3, 34, '#ffc48a', .5)     # 走道上空的灯串
    floor = Part('地面'); floor.face('plinth', [(-9, -12, 0), (38, -12, 0), (38, 9, 0), (-9, 9, 0)]); floor = floor.build()
    pick(*molds, *lows); bpy.ops.object.join(); whole = bpy.context.view_layer.objects.active; bpy.ops.object.transform_apply(location=True)
    unwrap(whole)
    # 展开后再把底托拆出来：它只接收果堆的投射，自身不能挡住果子
    tags = np.empty(len(whole.data.polygons), np.int32); whole.data.attributes['tag'].data.foreach_get('value', tags)
    split = whole.copy(); split.data = whole.data.copy(); bpy.context.collection.objects.link(split)
    for o, keep in ((whole, tags < 10), (split, tags >= 10)):
        import bmesh
        bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.where(~keep)[0]], context='FACES'); bm.to_mesh(o.data); bm.free()
    image = blank('摊位', RES, RES); split.hide_render = True
    target(whole, image); pick(whole)
    bpy.ops.object.bake(type='COMBINED', pass_filter=FULL, margin=3, use_clear=True, uv_layer='Light')
    split.hide_render = False; target(split, image)
    pick(*high); bpy.context.view_layer.objects.active = high[0]; bpy.ops.object.make_single_user(object=True, obdata=True); bpy.ops.object.join(); pick(bpy.context.view_layer.objects.active, split)   # 合成一个高模，投射快得多
    bpy.ops.object.bake(type='COMBINED', pass_filter=FULL, margin=2, use_clear=False, uv_layer='Light', use_selected_to_active=True, cage_extrusion=.06, max_ray_distance=.6)
    save(image, 'market-stalls', SCALE)
    for k, name in enumerate(NAMES):
        export(whole, name, (k * GAP, 0, 0), k)
    for k, name in ((0, 'fruit-goods'), (2, 'grill-goods')):
        export(split, name, (k * GAP, 0, 0), k + 10)
    finish('stalls')

# ---------- 牌楼 ----------
if does('gate'):
    wipe()
    arch = gate((0, 0, 0)).build()
    floor = Part('地面'); floor.face('plinth', [(-40, -30, 0), (40, -30, 0), (40, 20, 0), (-40, 20, 0)]); floor.build()
    unwrap(arch); image = blank('牌楼', RES, RES); target(arch, image); pick(arch)
    bpy.ops.object.bake(type='COMBINED', pass_filter=FULL, margin=3, use_clear=True, uv_layer='Light')
    save(image, 'market-gate', SCALE); export(arch, 'gate', (0, 0, 0))
    finish('gate')

# ---------- 广场：摊位、牌楼和灯串照在地面上的光 ----------
if does('ground'):
    wipe()
    for kind, x, z, yaw in plan['stalls']:
        p, _, bits = [*KINDS, stalls.table][kind]((x, -z, 0))
        for o in bits: bpy.data.objects.remove(o)
        p.build()
    gate((AISLE, -GATE_Z, 0)).build()
    for a, b, sag in plan['strings']:
        n = max(2, round(math.dist(a, b) / 3))
        for i in range(n):
            t = (i + .5) / n
            lamp(a[0] + (b[0] - a[0]) * t, -(a[2] + (b[2] - a[2]) * t), a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t), 46, '#ffbe7c', .5)
    for x in (-56.75, 56.75):
        for z in (57.8, -39.8): lamp(x, -z, 5.9, 420, '#ffd1a3', .3)
    g = Part('广场'); x0, x1, z0, z1 = AREA
    g.face('ground', [(x0, -z1, 0), (x1, -z1, 0), (x1, -z0, 0), (x0, -z0, 0)], [(0, 0), (1, 0), (1, 1), (0, 1)]); g = g.build()
    w, h = 2048, 1856; image = blank('广场', w, h); target(g, image); pick(g)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0, use_clear=True, uv_layer='Art')
    save(image, 'market-ground', GROUND, 1)

if does('merge'):
    for name in ('stalls', 'gate'):
        base = len(blob); blob.extend(open(os.path.join(OUT, f'part-{name}.bin'), 'rb').read())
        for model, spot in json.load(open(os.path.join(OUT, f'part-{name}.json'))).items():
            info['models'][model] = {**spot, 'at': spot['at'] + base, 'index': spot['index'] + base}
    info['layout'] = plan
    open(os.path.join(OUT, 'market.bin'), 'wb').write(blob); json.dump(info, open(os.path.join(OUT, 'market.json'), 'w'), separators=(',', ':'))
    print('导出', round(len(blob) / 1e3), 'kB')
