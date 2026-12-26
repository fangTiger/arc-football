"""两层挑高大厅的精修件：石柱、回廊、拱窗、藻井与水晶吊灯。对应页面里的 gallery-hall.js，尺寸与位置一致。"""
import math

COLUMN = [(.50, 0), (.50, .16), (.46, .18), (.47, .26), (.43, .30), (.38, .33), (.365, .40)]


def grand(s, hide, width, back, front, height, gallery, walls, wood, trim, stone, warm, lampZ, lampX=0, dado=None, columns=True, light=1, ceiling=None, tint='#ffdcb0'):
    """hide 为骨架对应的网格序号。walls/wood/trim/stone 为材质。"""
    s.hide(*[s.items()[i] for i in hide]); half, length, middle = width / 2, front - back, (front + back) / 2; bays = int(length / 5.5); gap = length / bays; iron = s.mat('铸铁', '#17191b', .42, .7); night = s.night(); glow = s.glow('藏灯', tint, 7); ceiling = ceiling or s.mat('藻井板', '#6d6a62', tex='painted_plaster_wall', scale=2.6, tint=.8)
    box = s.box
    box(walls, 0, (height + gallery) / 2, back, width, height - gallery, .45, bevel=0); box(ceiling, 0, height + .22, middle, width + 2, .44, length + 2, bevel=0)

    def window():  # 拱窗，朝 +z，底边在原点
        arc = [(1.34 * math.cos(a), 3.5 + 1.5 * math.sin(a), 0) for a in [math.pi * k / 24 for k in range(25)]]
        import bpy; from stage import P
        ring = [(-1.34, 0, 0), (1.34, 0, 0), *arc]; me = bpy.data.meshes.new('窗'); me.from_pydata([tuple(P(x, y, .02)) for x, y, _ in ring], [], [tuple(range(len(ring)))]); s.add(bpy.data.objects.new('窗', me), night, 0, smooth=False)
        for off, r in ((.09, .085), (-.02, .04)): s.wire(trim if r < .05 else stone, [(-1.34 - off, 0, .1), *[(x * (1 + off / 1.34), y + off * math.sin(math.pi * k / 24), .1) for k, (x, y, _) in reversed(list(enumerate(arc)))], (1.34 + off, 0, .1)], r)
        for x in (-.67, 0, .67): box(iron, x, 2.45 + (.0 if x else .2), .07, .05, 4.6 if x else 5.0, .06)
        for y in (1.1, 2.3, 3.5): box(iron, 0, y, .07, 2.66, .05, .06)
        box(stone, 0, -.07, .14, 3.2, .14, .42); box(stone, 0, 5.12, .12, .3, .34, .22)
    def baluster(): s.lathe(iron, [(.05, 0), (.05, .06), (.028, .1), (.045, .34), (.05, .42), (.028, .62), (.03, .86), (.048, .9), (.048, .95)], steps=12)
    def column():
        r = .40; s.box(stone, 0, .1, 0, 1.02, .2, 1.02); h = gallery - .62
        s.lathe(trim, [(p * .98 if p < .5 else .5, y + .2) for p, y in COLUMN[1:]], steps=40)
        s.lathe(stone, [(.37, .55), (.375, h * .35), (.33, h - .5), (.325, h - .42)], steps=48)
        s.lathe(trim, [(.33, h - .44), (.36, h - .42), (.36, h - .38), (.335, h - .36), (.35, h - .28), (.46, h - .12), (.47, h - .08)], steps=40); s.box(stone, 0, h + .02, 0, 1.0, .2, 1.0); s.box(trim, 0, h - .1, 0, .92, .04, .92)
    kit, post, pillar = s.group(window), s.group(baluster), s.group(column) if columns else None
    cornice = [(0, 0), (.06, 0), (.09, .06), (.05, .1), (.12, .2), (.12, .26), (.18, .3), (.18, .36), (0, .36)]
    for side in (-1, 1):
        x, edge, yaw = side * (half - .25), side * (half - 2.54), -side * math.pi / 2; inner = x - side * .23
        box(walls, x, height / 2, middle, .46, height, length, bevel=0); box(wood, x - side, gallery, middle, 2.3, .4, length)
        s.sweep(trim, [(edge + side * .1, gallery - .3, back), (edge + side * .1, gallery - .3, front)][::-side], cornice); box(glow, edge + side * .32, gallery - .3, middle, .1, .03, length, bevel=0)
        box(wood, edge, gallery + 1.34, middle, .16, .08, length); box(trim, edge, gallery + 1.27, middle, .06, .04, length); box(iron, edge, gallery + .3, middle, .05, .04, length)
        for i in range(int(length / .3)): s.place(post, edge, gallery + .31, back + .15 + i * .3)
        for i in range(bays):
            z = back + (i + .5) * gap
            if pillar: s.place(pillar, edge + side * .14, 0, z - gap / 2 + .46)
            s.place(kit, inner, gallery + 1.46, z, yaw)
            s.panels(walls, inner, gallery + 3.4, z + gap / 2, gap - 3.5, 5.2, 1, 1, yaw, gap=.3)
            s.panels(dado or wood, inner - side * .01, 1.05, z, gap - .3, 1.7, 2, 1, yaw, gap=.12); s.panels(walls, inner, gallery * .5 + 1.0, z, gap - .5, gallery - 3.0, 1, 1, yaw, gap=.3)
            s.spot((inner - side * 1.1, gallery - .5, z), (inner, gallery * .35, z), 26 * light, tint, 80, .8)
        box(dado or wood, inner, 1.0, middle, .05, 2.0, length, bevel=0); box(trim, inner - side * .03, 2.02, middle, .07, .06, length); box(stone, inner - side * .03, .13, middle, .1, .26, length)
    # 正面回廊与四扇高窗
    box(wood, 0, gallery, back + .83, width, .4, 1.8); s.sweep(trim, [(-half, gallery - .3, back + 1.66), (half, gallery - .3, back + 1.66)], [(-a, b) for a, b in cornice]); box(wood, 0, gallery + 1.34, back + 1.76, width - 1, .08, .16); box(iron, 0, gallery + .3, back + 1.76, width - 1, .04, .05)
    for i in range(int((width - 5) / .3)): s.place(post, -half + 2.6 + i * .3, gallery + .31, back + 1.76)
    box(glow, 0, gallery - .31, back + 1.4, width - 5, .03, .1, bevel=0); wall = back + .235
    for x in (-.33, -.2, .2, .33):
        y = (gallery + height) / 2 + .4; w = width * .078; box(night, x * width, y, wall + .02, w, 4.4, .03, bevel=0); s.frame(stone, x * width, y, wall, w + .55, 5.0, ((0, 0), (0, .16), (.1, .2), (.16, .16), (.24, .14), (.28, .05), (.28, 0))); s.frame(trim, x * width, y, wall, w + .06, 4.5, ((0, 0), (0, .1), (.05, .1), (.05, 0)))
        for k in (-1, 0, 1): box(iron, x * width, y + k * 1.1, wall + .06, w, .05, .05)
        box(iron, x * width, y, wall + .06, .05, 4.4, .05); s.spot((x * width, height - .8, back + 1.7), (x * width, gallery, back), 55 * light, tint, 60)
    s.panels(walls, 0, (gallery + height) / 2 + .4, wall, width * .24, 5.0, 2, 1); s.panels(walls, -width * .265, (gallery + height) / 2 + .4, wall, width * .035, 5.0, 1, 1, gap=.1); s.panels(walls, width * .265, (gallery + height) / 2 + .4, wall, width * .035, 5.0, 1, 1, gap=.1)
    # 藻井：深框、线脚、藏灯
    bay = (width - 1.5) / 3
    for i in range(bays):
        z = back + (i + .5) * gap
        for x in (-bay, 0, bay):
            for k in (-1, 1):
                box(wood, x + k * (bay / 2 - .1), height - .4, z, .5, .8, gap); box(wood, x, height - .4, z + k * (gap / 2 - .1), bay, .8, .5)
                box(glow, x + k * (bay / 2 - .47), height - .52, z, .025, .025, gap - 1.1, bevel=0); box(glow, x, height - .52, z + k * (gap / 2 - .47), bay - 1.1, .025, .025, bevel=0)
            loop = [(x - bay / 2 + .35, height - .62, z - gap / 2 + .35), (x + bay / 2 - .35, height - .62, z - gap / 2 + .35), (x + bay / 2 - .35, height - .62, z + gap / 2 - .35), (x - bay / 2 + .35, height - .62, z + gap / 2 - .35)]; s.sweep(trim, loop, [(0, 0), (.08, .02), (.1, .07), (.02, .07)], closed=True)
    # 吊灯
    crystal = s.mat('水晶', '#fff3df', .04, 0, coat=1, glow='#ffd9a0', power=.22); bulb = s.glow('烛泡', '#ffd39a', 26); r0 = min(2.55, width * .083)
    def drop(): s.lathe(crystal, [(.004, -.34), (.05, -.2), (.062, -.1), (.03, .02), (.004, .05)], steps=8)
    def candle(): s.lathe(s.mat('烛管', '#e8dcc4', .5), [(.03, 0), (.03, .16)], steps=10); s.lathe(bulb, [(.004, .16), (.036, .2), (.03, .26), (.004, .34)], steps=10); s.lathe(trim, [(.02, -.05), (.07, -.01), (.07, .01)], steps=12)
    a, b = s.group(drop), s.group(candle)
    for z in lampZ:
        y = height - 2.5; s.lathe(trim, [(.05, 0), (.05, .5), (.1, .6), (.05, .7), (.04, 2.3), (.34, 2.42), (.36, 2.5)], (lampX, y, z), 24)
        for t, (k, n) in enumerate(((1, 40), (.72, 28), (.43, 18))):
            r, h = r0 * k, y - t * .76; ring = [(lampX + r * math.cos(2 * math.pi * i / 64), h, z + r * math.sin(2 * math.pi * i / 64)) for i in range(64)]; s.wire(trim, ring, .045, True); s.wire(trim, [(p[0], h - .1, p[2]) for p in ring], .018, True)
            for i in range(n):
                q = 2 * math.pi * i / n; s.place(a, lampX + r * math.cos(q), h - .12, z + r * math.sin(q), scale=1.1 + .4 * (i % 2)); s.place(a, lampX + r * .86 * math.cos(q + .1), h - .02, z + r * .86 * math.sin(q + .1), scale=.9)
                if i % 3 == 0: s.place(b, lampX + r * math.cos(q), h + .05, z + r * math.sin(q))
            for i in range(6): q = math.pi * i / 3; s.wire(trim, [(lampX, h + .55, z), (lampX + r * .5 * math.cos(q), h + .3, z + r * .5 * math.sin(q)), (lampX + r * math.cos(q), h, z + r * math.sin(q))], .018)
        s.point((lampX, y - .6, z), 380 * light, tint, 1.0)


def downlights(s, xs, zs, y, power=150, floor=0, tint='#ffdfb8', trim=None, angle=62):
    """嵌入式筒灯阵列。"""
    trim = trim or s.mat('灯圈', '#b9a07a', .3, 1); soft = s.glow('筒灯', tint, 25)
    for x in xs:
        for z in zs: s.lathe(trim, [(.12, 0), (.16, 0), (.16, .04), (.11, .04)], (x, y - .04, z), 24); s.lathe(soft, [(.001, 0), (.11, 0), (.11, .01)], (x, y - .02, z), 18); s.spot((x, y - .06, z), (x, floor, z), power, tint, angle, .8, .08)


def shell(s, mat, x0, x1, y1, z0, z1, back=True):
    """最外层的墙与顶，堵住接缝漏出的夜空。"""
    w, d, x, z = x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2; s.box(mat, x, y1 + .5, z, w + 2, .3, d + 2, bevel=0)
    for q in (x0 - .4, x1 + .4): s.box(mat, q, y1 / 2, z, .2, y1 + 1.4, d + 2, bevel=0)
    if back: s.box(mat, x, y1 / 2, z0 - .6, w + 2, y1 + 1.4, .2, bevel=0)
