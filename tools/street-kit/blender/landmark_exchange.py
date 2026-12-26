# 交易所：四层通透办公裙房、双层高门厅、深雨棚。弧形大屏、灯带和塔楼沿用原楼。由 landmarks.py 载入
FLOORS = [2.8, 8.35, 13.9, 19.45, 25.0]

def make_exchange():
    g = Solid('exchange')
    GY = .665; F = 22.0; W = 33.0; HX0, HX1 = -7.4, 21.4   # 门厅左右边界
    for x0, x1, z0, z1 in ((-37.5, -9.6, -25, 37), (23.6, 37.5, -25, 37), (-9.6, 23.6, 33, 37)): g.quad('granite', [(x0, GY, z1), (x1, GY, z1), (x1, GY, z0), (x0, GY, z0)], dens=.45)
    g.molding('granite', [(-37.5, 37), (37.5, 37), (37.5, -25), (-37.5, -25)], [(0, .1), (0, GY)], True, (.3, .5))
    # 台基
    ring = [(-W - .3, F + .5), (W + .3, F + .5), (W + .3, -F - .3), (-W - .3, -F - .3)]
    g.molding('granite', ring, [(.25, GY), (.25, 1.1), (.06, 1.2), (.06, 2.45), (.16, 2.5), (.16, 2.8), (-1.2, 2.8)], True, (.5, 1.2))
    # 大台阶和坡道侧墙
    stairs(g, -9.6, 23.6, GY, 2.8, 33, 28.2, 12); g.quad('floor', [(-9.6, 2.8, 28.2), (23.6, 2.8, 28.2), (23.6, 2.8, F), (-9.6, 2.8, F)], dens=1)
    for s, x0, x1 in ((-1, -10.6, -9.6), (1, 23.6, 24.6)): g.box('granite', x0, x1, GY, 3.1, 22.4, 33.3, 'xXYZ', dens=.8); g.box('bronze', x0 + .3, x1 - .3, 3.1, 3.16, 22.6, 33.1, 'Y', dens=.5)
    for x in (1.2, 12.8): rail(g, [(x, GY, 33.1), (x, 1.75, 30.7), (x, 2.8, 28.1)])

    # 楼层：楼板、顶棚灯带、内墙。角上和右侧整面通透
    def bay(front, a, b, y0, y1, fixed, sign, dens=.8):
        """一段玻璃幕墙：横梁、竖框。front 为真时沿 x 走，否则沿 z 走，fixed 为墙面位置"""
        n = max(1, round((b - a) / 2.28)); step = (b - a) / n
        def put(mat, u0, u1, v0, v1, d0, d1, faces, dens=.6):
            lo, hi = sorted((fixed + sign * d0, fixed + sign * d1))
            if front: g.box(mat, u0, u1, v0, v1, lo, hi, faces.replace('O', 'Z' if sign > 0 else 'z').replace('l', 'x').replace('r', 'X'), dens)
            else: g.box(mat, lo, hi, v0, v1, u0, u1, faces.replace('O', 'X' if sign > 0 else 'x').replace('l', 'z').replace('r', 'Z'), dens)
        put('dark', a, b, y0 - .42, y0 + .1, -.1, .16, 'OyY', dens); put('bronze', a, b, y0 - .2, y0 - .08, .16, .3, 'OyY', dens)
        put('dark', a, b, y0 + 1.02, y0 + 1.08, -.04, .06, 'OyY'); put('dark', a, b, y1 - .95, y1 - .9, -.04, .06, 'OyY')
        for i in range(n + 1):
            u = a + i * step; big = i % 4 == 0
            put('bronze' if not big else 'limestone', u - (.05 if not big else .42), u + (.05 if not big else .42), y0 + .1, y1 - .42, -.08, .42 if not big else .5, 'lrO', .9 if big else .6)
    def rooms(y0, y1, x0, x1, z0, z1, open_front=True):
        """靠玻璃一圈的室内：地面、顶棚、灯槽"""
        g.quad('wood', [(x0, y0 + .02, z1), (x1, y0 + .02, z1), (x1, y0 + .02, z0), (x0, y0 + .02, z0)], dens=.45)
        g.quad('marble', [(x0, y1 - .45, z0), (x1, y1 - .45, z0), (x1, y1 - .45, z1), (x0, y1 - .45, z1)], dens=.45)
    IN = 6.2
    for f, (y0, y1) in enumerate(zip(FLOORS, FLOORS[1:])):
        left = HX1 if f < 2 else 17.4   # 三层以上的正面左段被大屏占用
        bay(True, left + .2, W, y0, y1, F, 1); bay(False, -F, F, y0, y1, W, 1); bay(True, -W, W, y0, y1, -F, -1, .4)
        rooms(y0, y1, left, W - .1, F - IN, F - .1); rooms(y0, y1, W - IN, W - .1, -F + .1, F - IN); rooms(y0, y1, -W + .1, W - .1, -F + .1, -F + 3)
        # 内墙：正面、右侧、背面
        q = lambda m, p: g.quad(m, p, dens=.6)
        q('marble', [(left, y0, F - IN), (W - IN, y0, F - IN), (W - IN, y1, F - IN), (left, y1, F - IN)]); q('marble', [(W - IN, y0, F - IN), (W - IN, y0, -F + 3), (W - IN, y1, -F + 3), (W - IN, y1, F - IN)])
        q('marble', [(W - IN, y0, -F + 3), (-W, y0, -F + 3), (-W, y1, -F + 3), (W - IN, y1, -F + 3)]); q('marble', [(left + .3, y0, F), (left + .3, y0, F - IN), (left + .3, y1, F - IN), (left + .3, y1, F)])
        q('dark', [(left - .1, y0, F + .1), (left + .5, y0, F + .1), (left + .5, y1, F + .1), (left - .1, y1, F + .1)])
        # 办公家具只放长桌一件；顶棚细灯带
        warm = f % 2 == 0; tube_ = 'glow' if warm else 'cool'
        for x in (left + 2.6, left + 7.2):
            if x + 1.6 < W - 1: g.box(tube_, x - .06, x + 3.4, y1 - .52, y1 - .46, F - 2.5, F - 2.38, 'xXyzZ', dens=.6); g.box('dark', x, x + 3, y0 + .72, y0 + .8, F - 3.6, F - 2.5, 'xXyYzZ', dens=.6); [g.box('dark', v, v + .06, y0, y0 + .72, F - 3.5, F - 2.6, 'xXzZ', dens=.4) for v in (x + .1, x + 2.8)]
        for z in range(-18, 16, 6): g.box(tube_, W - 2.6, W - 2.48, y1 - .52, y1 - .46, z, z + 3.6, 'xXyzZ', dens=.6); g.box('dark', W - 3.6, W - 2.5, y0 + .72, y0 + .8, z + .2, z + 3.2, 'xXyYzZ', dens=.6)
        for z in range(-16, 16, 8): lamp('AREA', W - 2.6, y1 - .6, z + 2, 210, '#ffd2a0' if warm else '#e6ecff', 2.4, (W - 2.6, 0, z + 2))
        for x in (24, 30): lamp('AREA', x, y1 - .6, F - 2.4, 230, '#ffd2a0' if warm else '#e6ecff', 2.4, (x, 0, F - 2.4))
        for x in range(-28, 33, 10): lamp('AREA', x, y1 - .6, -F + 1.6, 160, '#ffd2a0', 1.6, (x, 0, -F + 1.6))
    # 角柱与女儿墙檐口
    for x, z in ((W, F), (W, -F), (-W, -F)): g.box('limestone', x - .55, x + .55, 2.8, 25, z - .55, z + .55, 'xXzZ', dens=.7)
    top = [(-W - .2, F + .2), (W + .2, F + .2), (W + .2, -F - .2), (-W - .2, -F - .2)]
    g.molding('dark', top, [(0, 24.9), (.3, 24.95), (.3, 25.75), (.9, 25.9), (.95, 26.45), (.1, 26.5), (-1.5, 26.5)], True, (.5, 1.1))
    g.molding('glow', top, [(.34, 25.78), (.62, 25.83)], True, (.3, 1)); g.quad('slate', [(-W, 26.45, F), (W, 26.45, F), (W, 26.45, -F), (-W, 26.45, -F)], dens=.15)
    # 弧形大屏的铜边框和下沿石座
    cx, cz, R = -24.52, 13.27, 9.24; arc = [(cx - R - .1, -21.3), *((cx - (R + .1) * math.cos(math.pi / 2 * i / 20), cz + (R + .1) * math.sin(math.pi / 2 * i / 20)) for i in range(21)), (-9.55, cz + R + .1)]
    for a, b in ((2.5, 2.86), (25.55, 25.85)): g.molding('bronze', arc, [(-.3, a), (.32, a), (.32, b), (-.3, b)], dens=(.6, 1.2))
    g.box('bronze', -9.7, -9.3, 2.8, 17.6, F - .2, F + .95, 'xXZ', dens=.8); g.box('bronze', 17.0, 17.4, 17.4, 25.7, F - .1, F + .85, 'xXZ', dens=.8); g.box('bronze', -9.7, 17.4, 17.2, 17.5, F + .1, F + .85, 'yYZ', dens=.8)

    # ---------- 门厅 ----------
    zb = 9.; yt = 13.3
    g.quad('floor', [(HX0, 2.82, F), (HX1, 2.82, F), (HX1, 2.82, zb), (HX0, 2.82, zb)], dens=1.2)
    g.quad('marble', [(HX0, yt, zb), (HX1, yt, zb), (HX1, yt, F), (HX0, yt, F)], dens=.7)
    g.quad('marble', [(HX0, 2.8, F), (HX0, 2.8, zb), (HX0, yt, zb), (HX0, yt, F)]); g.quad('marble', [(HX1, 2.8, zb), (HX1, 2.8, F), (HX1, yt, F), (HX1, yt, zb)])
    g.quad('wood', [(HX0, 2.8, zb), (HX1, 2.8, zb), (HX1, yt, zb), (HX0, yt, zb)], dens=1)
    n = 46; c = g.chart(14, 5)   # 背墙木格栅
    g.quad('wood', [(HX0, 2.8, zb + .02), (HX1, 2.8, zb + .02), (HX1, yt, zb + .02), (HX0, yt, zb + .02)], light=(c, [(0, 0), (1, 0), (1, 1), (0, 1)]))
    for i in range(n):
        x = HX0 + (HX1 - HX0) * (i + .5) / n
        for k in range(4): g.box('wood', x - .11, x + .11, 2.8 + (yt - 2.8) * k / 4, 2.8 + (yt - 2.8) * (k + 1) / 4, zb, zb + .28, 'xXZ', light=(c, ((i + .5) / n, (k + .5) / 4)))
    g.box('marble', 2.2, 11.8, 2.8, 3.9, zb + 2.2, zb + 3.3, 'xXzZ', dens=1.2); g.box('bronze', 2.0, 12.0, 3.9, 3.98, zb + 2.1, zb + 3.5, 'xXyYzZ'); g.box('glow', 2.3, 11.7, 2.84, 2.9, zb + 3.3, zb + 3.34, 'YZ', dens=.5)
    for r, y, t in ((3.6, 9.6, .13), (2.5, 10.6, .11)):   # 两圈吊灯，门厅唯一的主体
        for mat, a, b, h0, h1 in (('glow', r - t, r + t, y - .07, y), ('bronze', r - t * 1.4, r + t * 1.4, y, y + .12)):
            rg = lambda q, yy: [(7 + q * math.sin(math.tau * k / 48), yy, 15.5 + q * math.cos(math.tau * k / 48)) for k in range(48)]
            g.grid(mat, [rg(a, h1), rg(a, h0), rg(b, h0), rg(b, h1), rg(a, h1)], True, (.4, 1.5))
        for k in range(4): a = math.tau * k / 4 + .4; x, z = 7 + r * math.sin(a), 15.5 + r * math.cos(a); g.box('dark', x - .015, x + .015, y + .1, yt, z - .015, z + .015, 'xXzZ', dens=.2)
    for x in (-3, 7, 17):
        for z in (12, 18): lamp('AREA', x, 13.1, z, 620, '#ffd0a0', 3, (x, 0, z))
    lamp('POINT', 7, 9.2, 15.5, 900, '#ffcf9c', 1.6)
    for x in range(-6, 22, 3): lamp('SPOT', x, 12.9, zb + 1.6, 260, '#ffc68e', .1, (x, 4, zb), 70)
    # 玻璃正面：高竖框、横档、三组对开门
    zz = F + .3
    for i in range(11):
        x = HX0 + (HX1 - HX0) * i / 10; g.box('bronze', x - .07, x + .07, 2.8, 11.3, zz - .1, zz + .42, 'xXZ', dens=.9)
    for y, h in ((5.9, .22), (8.6, .1), (11.0, .4)): g.box('bronze', HX0, HX1, y, y + h, zz - .06, zz + .3, 'yYZ', dens=.9)
    for i in (2, 4, 5, 7):
        a = HX0 + (HX1 - HX0) * i / 10; b = a + (HX1 - HX0) / 10; m = (a + b) / 2
        for x in (a + .1, m - .06, m + .06, b - .1): g.box('dark', x - .05, x + .05, 2.8, 5.9, zz, zz + .16, 'xXZ', dens=.5)
        for x in (m - .28, m + .28): g.box('bronze', x - .03, x + .03, 3.5, 5.1, zz + .22, zz + .3, 'xXZ', dens=.5)
        g.box('dark', a, b, 2.8, 3.05, zz, zz + .16, 'YZ', dens=.5)
    # ---------- 雨棚 ----------
    x0, x1, z0, z1, y0, y1 = -9.4, 23.4, F, 32.0, 11.35, 12.7
    g.quad('wood', [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], dens=1); g.quad('slate', [(x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)], dens=.4)
    g.molding('dark', [(x0, z0), (x0, z1), (x1, z1), (x1, z0)], [(-.4, y0), (0, y0 - .02), (0, y0 + .28), (.1, y0 + .3), (.1, y1 - .3), (.28, y1 - .24), (.28, y1), (-.4, y1)], dens=(.9, 1.6))
    g.molding('bronze', [(x0, z0), (x0, z1), (x1, z1), (x1, z0)], [(.11, y0 + .5), (.2, y0 + .52), (.2, y1 - .5), (.11, y1 - .48)], dens=(.9, 1.2))
    for i in range(12):   # 顶棚木格与嵌入灯条
        x = x0 + 1.6 + (x1 - x0 - 3.2) * i / 11; g.box('wood', x - .12, x + .12, y0 - .2, y0, z0 + .4, z1 - .5, 'xXyZ', dens=.7)
        if i < 11: q = x + (x1 - x0 - 3.2) / 22; g.box('glow', q - .05, q + .05, y0 - .05, y0 - .01, z0 + 1.2, z1 - 1.4, 'xXyZ', dens=.4)
    for x in (-5, 1, 7, 13, 19):
        for z in (24.5, 29): lamp('AREA', x, y0 - .3, z, 330, '#ffc890', 1.6, (x, 0, z))
    for x in (x0 + 1.2, -.1 + 2, 12.1, x1 - 1.2):   # 四根圆石柱
        g.box('granite', x - .72, x + .72, 2.8, 3.1, 29.6 - .72, 29.6 + .72, 'xXYzZ'); g.lathe('limestone', x, 29.6, [(.6, 3.1), (.6, 3.3), (.52, 3.36), (.52, 10.9), (.6, 10.96), (.66, 11.16)], 28, (1.6, .8)); g.lathe('bronze', x, 29.6, [(.535, 3.4), (.545, 3.42), (.545, 3.62), (.535, 3.64)], 28, (.8, 1)); g.lathe('glow', x, 29.6, [(.62, 11.18), (.62, 11.24)], 28, (.4, .4))
        lamp('SPOT', x, 3.2, 31.2, 260, '#ffc080', .1, (x, 9, 29.8), 50); lamp('SPOT', x, 11., 30.9, 420, '#ffcb98', .15, (x, 2, 32.5), 80)
    # 招牌背板的铜框
    for a, b, c_, d in ((-7.5, 21.5, 13.3, 13.52), (-7.5, 21.5, 17.48, 17.2)): g.box('bronze', a, b, *sorted((c_, d)), F + .1, F + .9, 'xXyYZ', dens=.7)
    g.box('dark', -9.4, 23.4, 12.7, 17.2, F - .1, F + .35, 'xXyYZ', dens=.5)
    for x in range(-5, 21, 4): lamp('SPOT', x, 12.9, F + 2.2, 160, '#ffc890', .1, (x, 16, F + .4), 90)
    # 广场：灯柱、旗杆、长花台
    for s in (-1, 1):
        for z in (27.5, 34): lantern(g, s * 30, GY, z, 5.2)
        x = s * 24.9; g.lathe('granite', x, 31, [(.7, GY), (.7, 1.05), (.45, 1.15)], 16); g.lathe('bronze', x, 31, [(.13, 1.15), (.08, 11.4), (.17, 11.5), (.02, 11.75)], 10, (.8, .5))
    lamp('AREA', 0, 11, 62, 11000, '#ffd2a4', 36, (0, 10, 10)); lamp('AREA', 66, 12, 0, 4500, '#ffcb98', 24, (33, 10, 0)); lamp('AREA', -66, 12, 0, 3000, '#ffcb98', 24, (-33, 10, 0))
    # 弧形大屏映到广场和雨棚上的冷光
    lamp('AREA', -23, 13, 25, 2600, '#6fcfe6', 12, (-23, 0, 36)); lamp('AREA', -36, 13, 0, 1500, '#6fcfe6', 12, (-44, 0, 0)); lamp('AREA', 5, 21, 23.6, 900, '#6fcfe6', 8, (5, 12, 30))
    return g
