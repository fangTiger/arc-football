# 汇兑所：新古典柱廊、三座大门、两翼拱窗。由 landmarks.py 载入
def arch_points(cx, y, half, spring, n=16):
    """拱洞轮廓：从左下起，经拱顶到右下"""
    return [(cx - half, y)] + [(cx - half * math.cos(math.pi * i / n), y + spring + half * math.sin(math.pi * i / n)) for i in range(n + 1)] + [(cx + half, y)]

def arched_window(g, cx, y, z, half, spring, depth=.9):
    top = y + spring + half; edge = arch_points(cx, y, half, spring)
    # 洞口上方的墙面：拱边到方框之间
    box = [(cx - half, y)] + [(cx - half * 1.0, y + spring)] + [(max(cx - half, min(cx + half, cx - half * math.cos(math.pi * i / 16) * 1.42)), top) if 0 < i < 16 else ((cx - half, y + spring + half * .0) if i == 0 else (cx + half, y + spring)) for i in range(17)][1:] + [(cx + half, y)]
    arc = edge[1:-1]; lid = [(p[0], top) for p in arc]
    c = g.chart(half * 2, half)
    for i in range(len(arc) - 1):
        st = lambda p: ((p[0] - cx + half) / (2 * half), (p[1] - y - spring) / half); q = [arc[i], arc[i + 1], lid[i + 1], lid[i]]
        g.quad('limestone', [(*p, z) for p in q], light=(c, [st(p) for p in q]))
    g.grid('limestone', [[(*p, z - depth) for p in edge], [(*p, z) for p in edge]][::-1], dens=(1, 1.5))
    # 外框线脚、拱心石、窗台
    for r0, r1, d in ((1.0, 1.1, .16), (1.1, 1.24, .28)):
        def ring(k, zz): return [(cx + (p[0] - cx) * k, y + spring + (p[1] - y - spring) * k if p[1] > y + spring else p[1], zz) for p in edge]
        g.grid('carved', [ring(r1, z), ring(r1, z + d), ring(r0, z + d), ring(r0, z)][::-1], dens=(1, 2))
    g.box('carved', cx - .27, cx + .27, top - .12, top + .72, z, z + .46, 'xXyYZ')
    g.box('carved', cx - half * 1.2, cx + half * 1.2, y - .34, y, z - depth, z + .42, 'xXyYZ')
    for s in (-1, 1): g.box('carved', cx + s * half * 1.05 - .16, cx + s * half * 1.05 + .16, y - .85, y - .34, z, z + .3, 'xXyZ')
    # 铜窗格
    zz = z - depth + .1
    for x in (-half * .36, half * .36): g.box('bronze', cx + x - .045, cx + x + .045, y, y + spring + half * .92, zz, zz + .1, 'xXZ', dens=.5)
    for yy in [y + .05 + k * spring / 4 for k in range(5)]: g.box('bronze', cx - half, cx + half, yy - .04, yy + .04, zz, zz + .09, 'yYZ', dens=.5)
    g.box('bronze', cx - half, cx + half, y + spring - .09, y + spring + .09, zz, zz + .16, 'yYZ', dens=.5)

def make_fx():
    g = Solid('fx')
    # 场地台面与粗石台基
    for x0, x1, z0, z1 in ((-45.5, -12.4, -26, 35), (12.4, 45.5, -26, 35), (-12.4, 12.4, 34.2, 35)): g.quad('granite', [(x0, .665, z1), (x1, .665, z1), (x1, .665, z0), (x0, .665, z0)], dens=.35)
    g.molding('granite', [(-45.5, 35), (45.5, 35), (45.5, -26), (-45.5, -26)], [(0, .1), (0, .665)], True, (.3, .5))
    base = [(-44.5, 12.9), (-30, 12.9), (-30, 19.6), (30, 19.6), (30, 12.9), (44.5, 12.9), (44.5, -24.65), (-44.5, -24.65)]
    g.molding('granite', base, [(.35, .665), (.35, 1.25), (.12, 1.4)] + [q for k in range(4) for q in ((.12, 1.45 + k), (.12, 2.37 + k), (.02, 2.4 + k), (.02, 2.45 + k))][:16], True, (.45, .9))
    g.molding('carved', base, [(.02, 5.4), (.3, 5.5), (.42, 5.72), (.42, 5.9), (.2, 6.0), (-.4, 6.0)], True, (.45, 1.2))
    g.quad('floor', [(-30, 6, 19.6), (30, 6, 19.6), (30, 6, 6.85), (-30, 6, 6.85)], dens=.9)
    for s in (-1, 1): x0, x1 = sorted((s * 30, s * 44.5)); g.quad('granite', [(x0, 6, 13), (x1, 6, 13), (x1, 6, 12), (x0, 6, 12)], dens=.6)
    # 大台阶、两侧护墙与扶手
    stairs(g, -12.4, 12.4, .665, 6, 34.2, 19.9, 30); g.quad('floor', [(-12.4, 6, 19.9), (12.4, 6, 19.9), (12.4, 6, 19.6), (-12.4, 6, 19.6)])
    for s in (-1, 1):
        x0, x1 = sorted((s * 12.4, s * 15.4))
        for y1, z0, z1 in ((6.9, 19.6, 25.4), (3.9, 25.4, 34.6)):
            g.box('limestone', x0, x1, .665, y1, z0, z1, 'xXZ', dens=.8); g.box('carved', x0 - .16, x1 + .16, y1, y1 + .3, z0, z1 + .16, 'xXyYZ')
        lantern(g, s * 13.9, 4.2, 31.4, 4.6)
    for x in (-4.4, 4.4): rail(g, [(x, .665, 34.4), (x, 2.45, 29.4), (x, 4.24, 24.6), (x, 6, 19.7)])
    # 柱廊
    for i in range(10): column(g, (i - 4.5) * 5.94, 15.1, 6, 26.75, 1.3, 1.08)
    for i in range(10):
        x = (i - 4.5) * 5.94; g.box('bronze', x - .5, x + .5, 6, 6.18, 17.45, 17.85, 'xXYzZ', dens=.6); lamp('SPOT', x, 6.4, 17.6, 3600, '#ffc084', .12, (x, 19, 15.7), 58)
    # 额枋、齿饰、檐口
    front = [(-31, 8), (-31, 18.4), (31, 18.4), (31, 8)][::1]; loop = [(-31, 18.4), (31, 18.4), (31, 6.8)]; whole = [(-31, 6.8), (-31, 18.4), (31, 18.4), (31, 6.8)]
    g.molding('carved', whole, [(-1.3, 27.42), (-1.3, 26.75), (-.55, 26.75), (-.55, 27.08), (-.46, 27.1), (-.46, 27.42), (-.36, 27.45), (-.36, 27.72), (-.18, 27.86), (-.1, 28.)], False, (.7, 1.3))
    g.molding('limestone', whole, [(-.1, 28.), (-.34, 28.02), (-.34, 30.75)], False, (.7, .8))
    g.molding('carved', whole, [(-.34, 30.75), (-.1, 30.85), (-.02, 31.), (-.02, 31.45), (.7, 31.5), (.74, 31.8), (.9, 31.95), (.98, 32.25), (-.2, 32.3)], False, (.7, 1.3))
    dentils(g, 'carved', -31, 31, 31.02, 31.42, 18.4, 18.82)
    for s in (-1, 1): dentils(g, 'carved', 7, 18.2, 31.02, 31.42, 31, 31.42, side=s)
    # 柱廊顶棚：藻井与嵌灯
    g.quad('carved', [(-31, 27.4, 6.8), (31, 27.4, 6.8), (31, 27.4, 18.2), (-31, 27.4, 18.2)], dens=.4)
    for i in range(9):
        for k, z in enumerate((9.1, 12.2)):
            x = (i - 4) * 5.94; a, b = 2.3, 1.15
            for r0, r1, y0, y1 in ((1.0, .84, 26.8, 26.95), (.84, .84, 26.95, 27.2), (.84, .6, 27.2, 27.3)):
                R = lambda r, y: [(x - a * r, y, z - b * r), (x + a * r, y, z - b * r), (x + a * r, y, z + b * r), (x - a * r, y, z + b * r)]
                g.grid('carved', [R(r0, y0), R(r1, y1)], True)
            g.lathe('lantern', x, z, [(.02, 27.02), (.26, 27.05), (.3, 27.2)], 8, (.5, .5))
            if k == 1: lamp('POINT', x, 26.4, z, 420, '#ffc68a', .3)
    for i in range(10): x = (i - 4.5) * 5.94; g.box('carved', x - .62, x + .62, 26.75, 27.4, 6.8, 14.2, 'xXy', dens=.7)
    g.box('carved', -31, 31, 26.8, 27.4, 10.35, 10.95, 'zZy', dens=.6)
    # 主墙与三座大门
    doors = [(-20.1, -11.9, 6, 20.6), (-5.4, 5.4, 6, 21.6), (11.9, 20.1, 6, 20.6)]
    wall(g, 'limestone', -29.8, 29.8, 6, 27.42, 6.85, doors, 1.3)
    g.molding('carved', [(-29.8, 6.85), (-20.9, 6.85)], [(.0, 6), (.22, 6), (.22, 7.1), (.06, 7.3), (0, 7.35)], dens=(.8, 1.2)); g.molding('carved', [(20.9, 6.85), (29.8, 6.85)], [(0, 6), (.22, 6), (.22, 7.1), (.06, 7.3), (0, 7.35)], dens=(.8, 1.2))
    for a, b, y0, y1 in doors:
        for k, (w0, w1, d) in enumerate(((0, .45, .2), (.45, .85, .38))):
            for x0, x1 in ((a - w1, a - w0), (b + w0, b + w1)): g.box('carved', x0, x1, y0, y1 + w1, 6.85, 6.85 + d, 'xXZ')
            g.box('carved', a - w1, b + w1, y1 + w0, y1 + w1, 6.85, 6.85 + d, 'xXyYZ')
        g.molding('carved', [(a - 1.3, 6.85), (a - 1.3, 7.3), (b + 1.3, 7.3), (b + 1.3, 6.85)], [(-.44, y1 + 1.5), (.02, y1 + 1.5), (.1, y1 + 1.55), (.5, y1 + 1.85), (.55, y1 + 2.1), (.62, y1 + 2.2), (-.4, y1 + 2.3)], dens=(1, 1.5))
        g.box('limestone', a - .9, b + .9, y1 + .85, y1 + 1.5, 6.85, 7.15, 'xXZ')
        for s in (a - .9, b + .5): g.box('carved', s, s + .4, y1 + .5, y1 + 1.5, 7.15, 7.6, 'xXyZ')
        # 铜框玻璃门：下层对开门，上层竖格
        n = 4 if b - a < 9 else 6; step = (b - a) / n; zz = 5.75
        for i in range(n + 1): x = a + i * step; g.box('bronze', x - .1, x + .1, y0, y1, zz, zz + .26, 'xXZ', dens=.7)
        for yy, h in ((y0, .5), (y0 + 4.6, .5), (y0 + 5.9, .16), (y0 + 9.6, .16), (y1 - .3, .3)): g.box('bronze', a, b, yy, yy + h, zz, zz + .3, 'yYZ', dens=.8)
        for i in range(n):
            x = a + (i + .5) * step; g.box('bronze', x - .03, x + .03, y0 + 5.9, y1, zz + .04, zz + .16, 'xXZ', dens=.4)
            h = x + (step * .36 if i % 2 == 0 else -step * .36); g.box('bronze', h - .035, h + .035, y0 + 1., y0 + 2.6, zz + .3, zz + .42, 'xXZ', dens=.4)
    for x in (-8.65, 8.65, -24.8, 24.8):   # 门间壁灯
        g.box('bronze', x - .16, x + .16, 11., 12.5, 6.85, 7.05, 'xXyYZ'); g.lathe('lantern', x, 7.4, [(.16, 11.5), (.3, 11.8), (.3, 12.9), (.16, 13.2)], 8, (.5, .5)); lamp('POINT', x, 12.3, 7.9, 170, '#ffbf80', .25)
        g.box('bronze', x - .05, x + .05, 11.6, 11.7, 7.05, 7.3, 'xXyY', dens=.5)
    # 门内大厅：石墙、石地、三盏吊灯，保持空旷
    zb = -3.
    g.quad('floor', [(-29, 6.02, 5.6), (29, 6.02, 5.6), (29, 6.02, zb), (-29, 6.02, zb)], dens=.6); g.quad('marble', [(-29, 6, zb), (29, 6, zb), (29, 24, zb), (-29, 24, zb)], dens=.5)
    g.quad('marble', [(-29, 24, zb), (29, 24, zb), (29, 24, 5.6), (-29, 24, 5.6)], dens=.3); g.quad('marble', [(-29, 6, 5.6), (-29, 6, zb), (-29, 24, zb), (-29, 24, 5.6)], dens=.3); g.quad('marble', [(29, 6, zb), (29, 6, 5.6), (29, 24, 5.6), (29, 24, zb)], dens=.3)
    for x in (-24, -8, 8, 24): g.box('carved', x - .8, x + .8, 6, 24, zb, zb + .5, 'xXZ', dens=.5)
    for x in (-16, 0, 16):
        g.box('wood', x - 2.6, x + 2.6, 6, 7.15, zb + 2.4, zb + 3.2, 'xXZ'); g.box('floor', x - 2.7, x + 2.7, 7.15, 7.25, zb + 2.3, zb + 3.3, 'xXYZ')
        g.box('bronze', x - .03, x + .03, 17.6, 24, 1.47, 1.53, 'xXZ', dens=.4); g.lathe('bronze', x, 1.5, [(1.2, 17.), (1.25, 17.1), (1.2, 17.3)], 20, (.6, .6)); g.lathe('lantern', x, 1.5, [(.9, 16.2), (1.12, 16.5), (1.14, 17.)], 20, (.5, .5))
        lamp('POINT', x, 15.8, 1.5, 1500, '#ffc88e', .9)
    # 主体墙身（侧面、背面）与女儿墙檐口
    body = [(-29.8, 6.85), (29.8, 6.85), (29.8, -24.5), (-29.8, -24.5)]
    g.molding('limestone', body[1:] + [body[0]], [(0, 24), (0, 35.6)], False, (.4, .5)); g.quad('limestone', [(29.8, 6, -24.5), (-29.8, 6, -24.5), (-29.8, 24, -24.5), (29.8, 24, -24.5)], dens=.3)
    g.molding('carved', body, [(0, 35.6), (.2, 35.75), (.2, 36.2), (.85, 36.3), (.9, 36.7), (1.1, 37.), (.1, 37.1), (.1, 39.), (.3, 39.1), (.3, 39.4), (-3, 39.4)], True, (.4, 1))
    for s in (-1, 1): dentils(g, 'carved', -24.3, 6.6, 35.8, 36.2, 29.95, 30.4, side=s)
    # 山花：斜檐、凹进的三角墙、钟框与枝叶
    W, H, Y = 31.9, 12.0, 32.3; slope = math.atan2(H, W); zt = 17.7
    def tri(z, inset=0): k = 1 - inset; return [(-W * k, Y, z), (W * k, Y, z), (0, Y + H * k, z)]
    c = g.chart(W * 1.4, H * 1.4)
    for i in range(12):
        x0, x1 = -W + W * i / 6, -W + W * (i + 1) / 6; f = lambda x: Y + H * (1 - abs(x) / W); p = [(x0, Y, zt), (x1, Y, zt), (x1, f(x1), zt), (x0, f(x0), zt)]
        g.quad('limestone', p, light=(c, [((q[0] + W) / (2 * W), (q[1] - Y) / H) for q in p]))
    for s in (-1, 1):
        prof = [(0, 0), (.45, .02), (.5, .3), (1.05, .36), (1.1, .72), (1.3, .95), (1.3, 1.15)]   # (外挑, 沿法线高度)
        rows = []
        for o, h in prof:
            nx, ny = math.sin(slope) * h, math.cos(slope) * h; a, b = (s * (W + .9) + s * nx, Y - .34 + ny, zt + o), (0, Y + H + h / math.cos(slope) - .0, zt + o)
            rows.append([a, b] if s < 0 else [b, a])
        g.grid('carved', rows, dens=(.8, 1.4)); top = rows[-1]; back = [(p[0], p[1], 2.) for p in top]
        g.quad('slate', [top[0], top[1], back[1], back[0]], dens=.25)
        n = 44; cc = g.chart(20, .3)
        for i in range(1, n - 1):
            t = i / n; x, y = s * W * (1 - t), Y + H * t; d = .17; g.box('carved', x - d, x + d, y - .28, y + .1, zt, zt + .4, 'xXyZ', light=(cc, (t, .5)))
        g.quad('carved', [(s * W * (1 - q), Y + H * q - v, zt + .02) for q, v in ((0, .3), (1, .3), (1, 0), (0, 0))][::1 if s < 0 else -1], light=(cc, [(0, 0), (1, 0), (1, 1), (0, 1)] if s < 0 else [(0, 1), (1, 1), (1, 0), (0, 0)]))
    ring = lambda r, z, n=36: [(r * math.sin(math.tau * k / n), 36.8 + r * math.cos(math.tau * k / n), z) for k in range(n)][::-1]
    g.grid('bronze', [ring(3.3, zt), ring(3.3, 18.7), ring(3.05, 19.05), ring(2.6, 19.12)], True, (1, 1.5))
    for s in (-1, 1):   # 钟两侧的铜枝叶，沿山花底边舒展
        lc = g.chart(8, .5); g.quad('limestone', [(s * 4 - 0 if s > 0 else -20, 33.2, zt + .03), (20 if s > 0 else -4, 33.2, zt + .03), (20 if s > 0 else -4, 33.9, zt + .03), (4 if s > 0 else -20, 33.9, zt + .03)], light=(lc, [(0, 0), (1, 0), (1, 1), (0, 1)]))
        for i in range(27):
            t = i / 26; x, y = s * (4.4 + t * 16.2), 34.5 + 1.6 * math.sin(t * 2.6) - t * 1.9
            for up in (-1, 1):
                a = up * .5 + (1.3 - t * 2.2) * .3; w, l = .21, 1.3 * (1 - t * .5); dx, dy = s * math.cos(a), math.sin(a); nx, ny = -dy, dx
                p = [(x, y), (x + dx * l * .5 + nx * w, y + dy * l * .5 + ny * w), (x + dx * l, y + dy * l), (x + dx * l * .5 - nx * w, y + dy * l * .5 - ny * w)]
                m = (x + dx * l * .5, y + dy * l * .5, zt + .5)
                order = p if s > 0 else p[::-1]; at = (lc, (t if s > 0 else 1 - t, .5))
                for q in ((order[0], order[1]), (order[1], order[2]), (order[2], order[3]), (order[3], order[0])): g.quad('bronze', [(*q[1], zt + .22), (*q[0], zt + .22), m, m][::-1], light=at, shade=1. if q[0][1] > y else .75)
    for x in (-22, -13, -5.5, 5.5, 13, 22): lamp('SPOT', x, 32.6, 20.9, 1500, '#ffbe7c', .15, (x * .8, 36.5, zt), 100)
    # 两翼
    for s in (-1, 1):
        x0, x1 = sorted((s * 29.8, s * 44.6)); cx = s * 37.2; zf = 12.25; z0 = -23.2; wins = [cx + d for d in (-4.7, 0, 4.7)]; hf, sp, y0 = 1.45, 5.4, 9.4
        wall(g, 'limestone', x0, x1, 6, 22.4, zf, [(x - hf, x + hf, y0, y0 + sp + hf) for x in wins], .0)
        for x in wins: arched_window(g, x, y0, zf, hf, sp)
        for x in (x0 + .75, cx - 2.35, cx + 2.35, x1 - .75):   # 壁柱
            g.box('carved', x - .55, x + .55, 6, 6.8, zf, zf + .42, 'xXYZ'); g.box('limestone', x - .45, x + .45, 6.8, 20.9, zf, zf + .28, 'xXZ', dens=1.2)
            g.box('carved', x - .52, x + .52, 20.9, 21.1, zf, zf + .36, 'xXyYZ'); g.box('carved', x - .6, x + .6, 21.6, 22.0, zf, zf + .46, 'xXyZ'); g.box('limestone', x - .48, x + .48, 21.1, 21.6, zf, zf + .32, 'xXZ')
            g.box('bronze', x - .3, x + .3, 5.98, 6.12, zf + .3, zf + .62, 'xXYzZ', dens=.6); lamp('SPOT', x, 6.4, zf + 1.5, 2300, '#ffc084', .1, (x, 17, zf), 50)
        side = [(x0, -23.2), (x0, zf), (x1, zf), (x1, -23.2)] if s < 0 else [(x0, zf), (x1, zf), (x1, -23.2)]
        g.molding('carved', [(x0, zf), (x1, zf), (x1, z0), (x0, z0)], [(0, 22), (.3, 22.05), (.34, 22.5), (.42, 22.55), (.42, 22.95), (1., 23.), (1.05, 23.3), (1.25, 23.6), (.1, 23.7), (.1, 24.)], True, (.6, 1.2))
        dentils(g, 'carved', x0, x1, 22.55, 22.93, zf + .4, zf + .85)
        # 侧墙与侧窗
        X = s * 44.6; zs = [1, -9, -19]
        for a, b in zip([zf] + [q for z in zs for q in (z + 5.4, z + 2.1)], [q for z in zs for q in (z + 5.4, z + 2.1)] + [z0]):
            solid = not any(abs(a - (z + 5.4)) < .01 and abs(b - (z + 2.1)) < .01 for z in zs)
            for y0_, y1_ in (((6, 22.4),) if solid else ((6, 10), (18.3, 22.4))):
                p = [(X, y0_, a), (X, y0_, b), (X, y1_, b), (X, y1_, a)]; g.quad('limestone', p if s > 0 else [p[1], p[0], p[3], p[2]], dens=.8)
        for z in zs:
            a, b = z + 2.1, z + 5.4; q = X - s * .7
            for P in ([(X, 10, b), (X, 10, a), (q, 10, a), (q, 10, b)], [(q, 18.3, b), (q, 18.3, a), (X, 18.3, a), (X, 18.3, b)], [(q, 10, b), (X, 10, b), (X, 18.3, b), (q, 18.3, b)][::-1], [(X, 10, a), (q, 10, a), (q, 18.3, a), (X, 18.3, a)][::-1]): g.quad('limestone', P if s > 0 else P[::-1])
            for x_, y_, w_ in ((0, 9.7, .3), (0, 18.3, .45)): g.box('carved', *sorted((X, X + s * .4)), y_, y_ + w_, a - .4, b + .4, 'xXyYzZ')
            for zz in (a + 1.1, b - 1.1): g.box('bronze', *sorted((q, q + s * .12)), 10, 18.3, zz - .05, zz + .05, ('X' if s > 0 else 'x') + 'zZ', dens=.5)
            for yy in (10, 12, 14, 16, 18.2): g.box('bronze', *sorted((q, q + s * .1)), yy, yy + .1, a, b, ('X' if s > 0 else 'x') + 'yY', dens=.5)
        g.quad('limestone', [(x1, 6, z0), (x0, 6, z0), (x0, 22.4, z0), (x1, 22.4, z0)], dens=.3)
        # 室内：一层浅浅的石墙房间，三盏小吊灯
        ix = sorted((s * 30.2, s * 43.6)); g.quad('marble', [(ix[0], 8, 7), (ix[1], 8, 7), (ix[1], 19, 7), (ix[0], 19, 7)], dens=.4); g.quad('marble', [(ix[0], 19, 7), (ix[1], 19, 7), (ix[1], 19, zf - .9), (ix[0], 19, zf - .9)], dens=.3)
        g.quad('floor', [(ix[0], 8.6, zf - .9), (ix[1], 8.6, zf - .9), (ix[1], 8.6, 7), (ix[0], 8.6, 7)], dens=.4)
        for x in wins: lamp('POINT', x, 15.4, 9.8, 420, '#ffc88e', .4); g.lathe('lantern', x, 9.2, [(.1, 15.), (.36, 15.2), (.36, 15.6), (.1, 15.8)], 10, (.5, .5)); g.box('bronze', x - .02, x + .02, 15.8, 19, 9.18, 9.22, 'xXZ', dens=.4)
        for x, face in ((ix[0] - .3, 1), (ix[1] + .3, -1)):   # 房间两端的侧墙，斜看时不会穿到外面
            p = [(x, 8, zf - .9), (x, 8, 6.9), (x, 19, 6.9), (x, 19, zf - .9)]; g.quad('marble', p if face > 0 else [p[1], p[0], p[3], p[2]], dens=.4)
        Q = s * 41.4; p = [(Q, 8, 6.6), (Q, 8, z0 + .5), (Q, 19, z0 + .5), (Q, 19, 6.6)]; g.quad('marble', p if s > 0 else [p[1], p[0], p[3], p[2]], dens=.3)
        for z in zs: lamp('POINT', s * 42.9, 16.5, z + 3.75, 260, '#ffc88e', .4)
        # 女儿墙栏杆
        rail_ = lambda a, b, y, h, t: g.molding('carved', [(x0 + .3, zf - .3), (x1 - .3, zf - .3), (x1 - .3, z0 + .3), (x0 + .3, z0 + .3)], [(-t, y), (t, y), (t, y + h), (-t, y + h)], True, (.5, 1))
        rail_(0, 0, 24., .28, .28); rail_(0, 0, 25.15, .24, .26)
        n = 22; cc = g.chart(8, .5); g.quad('carved', [(x0 + .3, 24.28, zf - .62), (x1 - .3, 24.28, zf - .62), (x1 - .3, 25.15, zf - .62), (x0 + .3, 25.15, zf - .62)], light=(cc, [(0, 0), (1, 0), (1, 1), (0, 1)]))
        for i in range(n): x = x0 + .75 + (x1 - x0 - 1.5) * i / (n - 1); g.lathe('carved', x, zf - .3, [(.1, 24.28), (.17, 24.5), (.07, 24.85), (.13, 25.15)], 6, light=(cc, (i / (n - 1), .5)))
        for x in (x0 + .55, cx - 2.35, cx + 2.35, x1 - .55): g.box('carved', x - .5, x + .5, 24, 25.55, zf - .75, zf + .1, 'xXYZz')
        g.quad('slate', [(x0, 24.05, zf), (x1, 24.05, zf), (x1, 24.05, z0), (x0, 24.05, z0)], dens=.2)
        lantern(g, s * 40.6, .665, 26, 5.6)
    # 汇率牌的石座与铜框，牌面沿用原来的动态画面
    g.box('granite', -41.2, -15.8 - .0, .665, 1.5, 28.9, 30.5, 'xXYzZ'); g.box('bronze', -40.9, -16.1, 1.5, 9.35, 29.2, 30.22, 'xXYzZ', dens=.8)
    # 广场灯的余光：让正面不至于死黑
    lamp('AREA', 0, 13, 64, 21000, '#ffd2a4', 40, (0, 12, 10)); lamp('AREA', 72, 14, 0, 6000, '#ffcb98', 24, (40, 12, 0)); lamp('AREA', -72, 14, 0, 6000, '#ffcb98', 24, (-40, 12, 0))
    # 檐口上的长条投光，照亮两翼和上部墙面
    for s in (-1, 1): lamp('SPOT', s * 37, 1.2, 25, 9000, '#ffc68e', .4, (s * 37, 15, 12), 80); lamp('SPOT', s * 22, 1.2, 26, 5200, '#ffc68e', .3, (s * 22, 6, 19.6), 90)
    return g
