# 四种布篷摊位和一套桌凳。每个摊宽 6.4 米、深 4.6 米，正面朝 -y。
import math
import random

from market_kit import M, Part, lamp, material, pile

EAVE, RIDGE, HALF, FRONT, BACK = 3.05, 4.75, 3.2, -2.3, 2.3


def palette(signs):
    material('steel', '#4a4c50', '#2d2f33', scale=9)
    material('pale', '#8d8a83', '#6f6c66', scale=9)
    material('plank', '#8a5a34', '#4b2d19', 'wood')
    material('crate', '#b58a55', '#7d5a33', 'wood', 9)
    material('bamboo', '#d8b67c', '#8c6334', 'bamboo', 9)
    material('red', '#c22f26', '#f0dfc0', 'stripe', cloth=.62)
    material('teal', '#25857f', '#ebe4d0', 'stripe', cloth=.62)
    material('cream', '#e3d3b0', '#cdb88f', cloth=.6, scale=2)
    material('ochre', '#e0a04c', '#b97a34', cloth=.6, scale=2)
    material('tarp', '#6c5540', '#55402f', scale=2, cloth=.25)
    material('red2', '#b8322a', '#8e1f1a', scale=5)
    material('cloth', '#7d211c', '#64170f', scale=3)
    material('white', '#ddd6c8', '#c3bbab', scale=12)
    material('dark', '#26231f', '#16130f', scale=9)
    material('orange', '#e8791c', '#c95d10', scale=30)
    material('apple', '#b81f1c', '#7e130f', scale=14)
    material('lime', '#86a832', '#5f7f1f', scale=20)
    material('lemon', '#e8bd2e', '#cf9b1c', scale=20)
    material('plum', '#5a2350', '#3c1436', scale=20)
    material('meat', '#a4552a', '#5b2611', scale=26)
    material('glass', '#cfe9e2', '#9cc7bf', scale=6)
    material('rose', '#d8607c', '#b8405e', scale=6)
    material('bulb', '#ffcf8a', emit=26)
    material('coal', '#ff5a1c', emit=5)
    material('tube', '#ff7ab0', emit=7)
    material('cyan', '#69e6e0', emit=6)
    material('art', '#ffffff', emit=1.7, image=signs)


def frame(p):
    for x in (-HALF + .12, HALF - .12):
        for y in (FRONT + .1, BACK - .1):
            p.tube('pale', (x, y, 0), (x, y, EAVE + .1), .045, 6)
        p.tube('pale', (x, FRONT + .1, EAVE), (x, BACK - .1, EAVE), .035, 5)
    for y in (FRONT + .1, BACK - .1):
        p.tube('pale', (-HALF + .12, y, EAVE), (HALF - .12, y, EAVE), .035, 5)


def valance(p, mat, a, b, top, drop=.42, waves=16):
    """篷沿垂下的花边：下缘为连续的半圆。"""
    n, rows = waves * 6, [[], []]
    for i in range(n + 1):
        t = i / n
        x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
        rows[1].append((x, y, top))
        rows[0].append((x, y, top - drop * (.6 + .4 * math.sqrt(abs(math.sin(math.pi * t * waves))))))
    p.grid(mat, rows, .015)


def gable(p, mat):
    """人字篷：两坡在支点之间微微下垂。"""
    over, cols = .42, 16
    for side in (-1, 1):
        rows = []
        for i in range(7):
            t = i / 6
            row = []
            for k in range(cols + 1):
                x = (-HALF - .15) + (2 * HALF + .3) * k / cols
                sag = .10 * math.sin(math.pi * t) + .05 * abs(math.sin(math.pi * k / cols * 2)) * math.sin(math.pi * t)
                row.append((x, side * (BACK + over) * (1 - t), EAVE + (RIDGE - EAVE) * t - sag))
            rows.append(row if side < 0 else row[::-1])
        p.grid(mat, rows, .02)
        for x in (-HALF - .15, HALF + .15):
            end = [(x, side * (BACK + over), EAVE - .02), (x, 0, EAVE - .02), (x, 0, RIDGE - .02)]
            p.face(mat, end if (x > 0) == (side < 0) else end[::-1])
    y = -(BACK + over)
    valance(p, mat, (-HALF - .15, y), (HALF + .15, y), EAVE)
    valance(p, mat, (HALF + .15, -y), (-HALF - .15, -y), EAVE)


def peak(p, mat):
    """尖顶篷：四面向中心收成一根尖，坡面内凹。"""
    w, d = HALF + .2, BACK + .4
    ring = [(-w, -d), (w, -d), (w, d), (-w, d)]
    for i in range(4):
        (ax, ay), (bx, by) = ring[i], ring[(i + 1) % 4]
        rows = []
        for j in range(9):
            t = j / 8
            k, z = (1 - t) ** 1.0, EAVE + 2.7 * t ** 1.75
            rows.append([((ax + (bx - ax) * s / 8) * k, (ay + (by - ay) * s / 8) * k, z - .05 * math.sin(math.pi * s / 8) * (1 - t)) for s in range(9)])
        p.grid(mat, rows, .02)
        valance(p, mat, (ax, ay), (bx, by), EAVE, .36, 14 if i % 2 == 0 else 10)
    p.lathe('pale', 0, 0, [(.09, EAVE + 2.66), (.05, EAVE + 2.9), (.11, EAVE + 3.), (0, EAVE + 3.16)], 8)


def lean(p, mat):
    """单坡篷：后高前低，前沿用斜撑挑出。"""
    rows, cols = [], 16
    for i in range(8):
        t = i / 7
        rows.append([(-HALF - .15 + (2 * HALF + .3) * k / cols, FRONT - .95 + (BACK - FRONT + 1.1) * t, EAVE - .1 + 1.15 * t - .09 * math.sin(math.pi * t) - .04 * abs(math.sin(math.pi * k / cols * 3))) for k in range(cols + 1)])
    p.grid(mat, rows, .02)
    valance(p, mat, (-HALF - .15, FRONT - .95), (HALF + .15, FRONT - .95), EAVE - .1, .36, 18)
    for side in (-1, 1):
        x = side * (HALF + .13)
        end = [(x, FRONT - .9, EAVE - .1), (x, BACK, EAVE - .1), (x, BACK, EAVE + .95)]
        p.face(mat, end if side > 0 else end[::-1])
        p.tube('pale', (side * (HALF - .12), FRONT + .1, EAVE - .7), (side * (HALF - .12), FRONT - .9, EAVE - .12), .03, 5)
    p.tube('pale', (-HALF, FRONT - .9, EAVE - .12), (HALF, FRONT - .9, EAVE - .12), .03, 5)


def shell(p, back='tarp', counter='plank'):
    """后墙、半截侧帘和柜台。"""
    rows = [[(HALF - .1 - (2 * HALF - .2) * k / 14, BACK - .06 + .05 * math.sin(k * 2.4), z) for k in range(15)] for z in (.05, 1.1, 2.1, EAVE)]
    p.grid(back, [row[::-1] for row in rows], .02)
    for side in (-1, 1):
        x = side * (HALF - .08)
        rows = [[(x + .03 * math.sin(k * 2.2), BACK - .1 - 2.3 * k / 8, z) for k in range(9)] for z in (.05, 1.6, EAVE)]
        p.grid(back, rows if side > 0 else [row[::-1] for row in rows], .02)
    p.box(counter, -HALF + .25, HALF - .25, FRONT + .15, FRONT + 1.1, .08, .92, 'd')
    p.box('crate', -HALF + .15, HALF - .15, FRONT + .05, FRONT + 1.2, .92, 1., '')
    for k in range(9):
        x = -HALF + .35 + (2 * HALF - .7) * k / 8
        p.box('dark', x - .02, x + .02, FRONT + .13, FRONT + .15, .12, .9, 'bd')
    p.box('plank', -HALF + .4, HALF - .4, BACK - .62, BACK - .16, 1.5, 1.56)
    p.box('plank', -HALF + .4, HALF - .4, BACK - .62, BACK - .16, 2.12, 2.18)


def board(p, row, y, z, w=3.3, h=.62):
    """灯箱招牌：文字取自图集第 row 行。"""
    p.box('dark', -w / 2 - .06, w / 2 + .06, y + .012, y + .16, z - h / 2 - .06, z + h / 2 + .06)
    v0, v1 = 1 - (row + 1) / 4, 1 - row / 4
    p.face('art', [(-w / 2, y, z - h / 2), (w / 2, y, z - h / 2), (w / 2, y, z + h / 2), (-w / 2, y, z + h / 2)], [(0, v0), (1, v0), (1, v1), (0, v1)])
    for side in (-1, 1):
        p.tube('steel', (side * w * .36, y + .1, z + h / 2), (side * w * .36, y + .5, z + h / 2 + .3), .02, 4)


def bulbs(p, spots, watts=135):
    for x, y, z in spots:
        p.tube('dark', (x, y, z + .1), (x, y, z + .62), .012, 4)
        p.lathe('dark', x, y, [(.035, z + .06), (.03, z + .13), (0, z + .14)], 6)
        p.lathe('bulb', x, y, [(0, z - .1), (.06, z - .06), (.08, z), (.05, z + .06)], 8)
        lamp(p.at[0] + x, p.at[1] + y, z - .16, watts)


def stock(p, roll, kinds):
    """后架上的箱、罐，数量少而整齐。"""
    for z in (1.56, 2.18):
        x = -HALF + .55
        while x < HALF - .75:
            w = roll.uniform(.28, .52)
            if roll.random() < .78:
                kind = roll.choice(kinds)
                if kind == 'crate':
                    p.box('crate', x, x + w, BACK - .56, BACK - .24, z, z + roll.uniform(.22, .38), 'd')
                else:
                    p.lathe(kind, x + w / 2, BACK - .4, [(.11, z), (.12, z + .22), (.07, z + .27), (.07, z + .32), (0, z + .33)], 9)
            x += w + .08


def fruit(at):
    p, low, balls, roll = Part('鲜果', at), Part('鲜果底托', at), [], random.Random(3)
    frame(p); gable(p, 'red'); shell(p); board(p, 0, FRONT - .56, EAVE + .52)
    stock(p, roll, ['crate', 'crate', 'glass'])
    kinds = ['orange', 'apple', 'lime', 'lemon', 'plum', 'orange', 'lemon', 'apple', 'orange', 'lime']
    for tier in range(2):
        y0, y1, z0 = FRONT - .55 + tier * .8, FRONT + .2 + tier * .8, .62 + tier * .42
        for k in range(5):
            x0 = -HALF + .3 + k * (2 * HALF - .6) / 5
            x1 = x0 + (2 * HALF - .6) / 5 - .06
            slope = .26
            p.face('crate', [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0 + slope), (x0, y1, z0 + slope)])
            for a, b in ((x0, x0 + .03), (x1 - .03, x1)):
                for q in ([(a, y0, z0 - .12), (a, y1, z0 + slope - .12), (a, y1, z0 + slope + .1), (a, y0, z0 + .1)],):
                    p.face('crate', q[::-1]); p.face('crate', [(b, *c[1:]) for c in q])
            p.box('crate', x0, x1, y0 - .03, y0, z0 - .14, z0 + .1)
            mat = kinds[tier * 5 + k]
            r = .1 if mat in ('orange', 'apple', 'lemon') else .075
            balls += pile(at, x0 + .05, x1 - .05, y0 + .03, y1 - .05, z0, z0 + slope, mat, r, tier * 7 + k)
            # 底托：略高于果堆的鼓面，烘焙时把果子投上来
            rows = []
            for i in range(9):
                t = i / 8
                rows.append([(x0 + .02 + (x1 - x0 - .04) * s / 10, y0 + (y1 - y0) * t, z0 + slope * t + .03 + r * (1.5 * min(1, 3.2 * t, 3.2 * (1 - t), 4.2 * s / 10, 4.2 * (1 - s / 10)) + .75 * math.sin(math.pi * t) * math.sin(math.pi * s / 10))) for s in range(11)])
            low.grid('orange', rows)
        p.box('plank', -HALF + .3, HALF - .3, FRONT - .5 + tier * .8, FRONT + .1 + tier * .8, .05, .5 + tier * .4, 'd')
    bulbs(p, [(-1.9, -1.5, 2.35), (0, -1.5, 2.3), (1.9, -1.5, 2.35), (0, .7, 2.5)])
    return p, low, balls


def dimsum(at):
    p, roll = Part('点心', at), random.Random(5)
    frame(p); peak(p, 'cream'); shell(p, 'cloth', 'cloth'); board(p, 1, FRONT - .46, EAVE + .2, 3.4, .66)
    stock(p, roll, ['bamboo', 'white', 'crate'])
    for k, high in enumerate((4, 2, 5, 3, 1, 4)):
        x, y, r = -2.5 + k * .98, FRONT + .58 + .1 * (k % 2), .39 - .03 * (k % 2)
        for i in range(high):
            z = 1. + i * .19
            p.lathe('bamboo', x, y, [(r, z), (r, z + .165), (r - .035, z + .165), (r - .035, z + .19)], 18)
        z = 1. + high * .19
        p.lathe('bamboo', x, y, [(r + .01, z - .02), (r + .01, z + .05), (r * .6, z + .11), (0, z + .13)], 18)
    bulbs(p, [(-1.7, -1.3, 2.3), (1.7, -1.3, 2.3), (0, -1.5, 2.25), (0, .7, 2.5)])
    return p, None, []


def grill(at):
    p, low, bits, roll = Part('烧烤', at), Part('烤架底托', at), [], random.Random(8)
    frame(p); lean(p, 'ochre'); shell(p, 'tarp', 'steel'); board(p, 2, FRONT - 1.02, EAVE + .42)
    stock(p, roll, ['crate', 'dark', 'white'])
    p.box('dark', -2.6, .9, FRONT + .2, FRONT + 1., 1., 1.12)
    p.face('coal', [(-2.52, FRONT + .27, 1.13), (.82, FRONT + .27, 1.13), (.82, FRONT + .93, 1.13), (-2.52, FRONT + .93, 1.13)])
    stick = Part('串', at)
    for k in range(26):
        x = -2.45 + k * .125
        stick.box('crate', x - .008, x + .008, FRONT - .02, FRONT + .9, 1.2, 1.215)
        for i in range(5):
            y, s = FRONT + .3 + i * .125, roll.uniform(.036, .05)
            stick.box(roll.choice(['meat', 'meat', 'apple', 'lime']), x - s, x + s, y, y + .1, 1.17, 1.25)
    bits.append(stick.build())
    low.grid('meat', [[(-2.56 + 3.4 * k / 10, FRONT - .02 + .98 * i / 5, 1.262) for k in range(11)] for i in range(6)])
    for k in range(5):
        x = 1.35 + .33 * k
        p.lathe('white', x, FRONT + .5, [(.13, 1.), (.14, 1.16), (.1, 1.17), (0, 1.12)], 10)
    # 排烟罩
    p.box('steel', -2.7, 1., FRONT + .35, FRONT + 1.15, 2.42, 2.52)
    p.tube('steel', (-.85, FRONT + .8, 2.5), (-.85, FRONT + .8, 4.6), .13, 10)
    p.lathe('steel', -.85, FRONT + .8, [(.22, 4.6), (.2, 4.66), (0, 4.8)], 10)
    lamp(at[0] - .85, at[1] + FRONT + .6, 1.4, 26, '#ff6a28', .5)
    bulbs(p, [(-2.2, -1.75, 2.2), (0, -1.8, 2.15), (2.2, -1.75, 2.2), (1.6, .4, 2.7), (-2.6, .9, 2.7)])
    return p, low, bits


def dessert(at):
    p, roll = Part('糖水', at), random.Random(12)
    frame(p); gable(p, 'teal'); shell(p, 'tarp', 'white'); board(p, 3, FRONT - .56, EAVE + .52)
    stock(p, roll, ['glass', 'rose', 'glass', 'lemon'])
    for k in range(12):
        x = -2.7 + k * .36
        mat = ['rose', 'lemon', 'glass', 'orange', 'lime'][k % 5]
        for y in (FRONT + .3, FRONT + .62):
            p.lathe(mat, x, y, [(.075, 1.), (.105, 1.24), (.105, 1.26), (0, 1.25)], 10)
    for k in range(3):
        p.lathe('pale', 1.75 + .5 * k, FRONT + .5, [(.2, 1.), (.21, 1.5), (.17, 1.54), (.05, 1.6), (0, 1.62)], 12)
    p.tube('cyan', (-HALF + .3, FRONT + .1, .84), (HALF - .3, FRONT + .1, .84), .025, 5)
    lamp(at[0], at[1] + FRONT - .2, .8, 14, '#69e6e0', .6)
    bulbs(p, [(-1.9, -1.5, 2.35), (0, -1.5, 2.3), (1.9, -1.5, 2.35), (0, .7, 2.5)])
    return p, None, []


def table(at):
    """摊前的折叠桌和四只塑料凳。"""
    p = Part('桌凳', at)
    p.box('white', -.62, .62, -.62, .62, .74, .78)
    for x in (-.5, .5):
        for y in (-.5, .5):
            p.tube('steel', (x, y, 0), (-x * .8, y, .74), .018, 5)
    for x, y in ((-1.05, .1), (1.05, -.1), (.1, 1.05), (-.1, -1.05)):
        p.lathe('red2', x, y, [(.2, 0), (.15, .42), (.17, .45), (0, .46)], 8)
    p.lathe('white', .2, .1, [(.06, .78), (.12, .86), (0, .83)], 10)
    p.lathe('white', -.25, -.2, [(.06, .78), (.12, .86), (0, .83)], 10)
    p.lathe('bulb', 0, .28, [(.045, .78), (.05, .92), (0, .94)], 8)
    lamp(at[0], at[1] + .28, 1.15, 5, size=.1)
    return p, None, []
