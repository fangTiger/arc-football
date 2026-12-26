"""交易所：石材与胡桃木的交易大厅。屏幕、钟和文字牌由页面实时绘制。"""
import math
import numpy as np


LOOK = {'reach': 4000, 'power': 5}


def build(s):
    items = s.items(); by = lambda *n: [items[i] for i in n]
    stone = s.tiles('地面', 'marble_01', (1.5, 1.5), '#3c4449', .8, .13, 5)
    slab = s.mat('石材', '#a9a298', tex='marble_01', scale=3.5, tint=.45, rough_mul=.9)
    dark = s.mat('深色石', '#2c3338', tex='marble_01', scale=2.4, tint=.8, rough_mul=.7)
    walnut = s.mat('胡桃木', '#6d4429', tex='american_walnut_veneer', scale=1.6, tint=.25, rough_mul=.8, turn=math.pi / 2)
    top = s.mat('桌面', '#7d5236', tex='european_walnut_veneer_04', scale=1.4, tint=.2, rough_mul=.62, coat=.25)
    bronze = s.mat('古铜', '#a9794a', .28, 1, brushed=True); steel = s.mat('黑钢', '#22282d', .38, .9, brushed=True); alloy = s.mat('铝', '#9aa1a6', .3, 1, brushed=True)
    plaster = s.mat('天花', '#8b8d8c', tex='painted_plaster_wall', scale=3, tint=.7); black = s.mat('黑塑料', '#101214', .42); fabric = s.mat('椅面', '#1d2226', tex='rough_linen', scale=.35, tint=1, bump=2)
    panel = s.mat('屏风面料', '#33434c', tex='rough_linen', scale=.5, tint=1)
    warm, cool, soft = s.glow('暖灯带', '#ffcf96', 14), s.glow('冷灯带', '#a5e6f2', 8), s.glow('柔光', '#ffdcb0', 22)

    # 实时画面：保留在页面上，这里只让它们发光、进倒影
    for i in (123, 124, 137, 146, 147):
        if items[i]['map']: s.add(s.mesh(items[i]), s.picture('屏' + str(i), items[i]['map'], 1.5), 0, s.extra, smooth=False)
    # 地面倒影网格、假光斑和贴图夜景由渲染结果取代
    s.hide(*by(138, 139, 140, 141, 119, 115, 51, 66), *by(*range(107, 113)), *by(*range(116, 119)), *by(120, 121, 122))

    # 地面与铜条
    s.hide(items[0]); s.box(stone, 0, -.1, 2, 37, .2, 39, bevel=0)
    for i in (1, 2, 3, 4): s.hide(items[i]); q = (items[i]['lo'] + items[i]['hi']) / 2; s.box(bronze, q[0], .001, 2, .05, .006, 38, bevel=0)
    for z in np.arange(-13, 21, 4.5): s.box(bronze, 0, .001, z, 31.5, .006, .03, bevel=0)

    # 后墙：竖向木格栅，下沿石材踢脚，上沿暗藏灯带
    s.hide(*by(*range(5, 24))); s.box(dark, 0, 8.1, -17.4, 37.2, 16.4, .4)
    for x in np.arange(-15.9, 16, .24): s.box(walnut, x, 2.15, -16.98, .13, 3.6, .16, bevel=.012)
    s.box(dark, 0, .2, -16.95, 33, .42, .32); s.box(bronze, 0, .43, -16.93, 33, .03, .3); s.box(bronze, 0, 3.98, -16.95, 33, .06, .3); s.box(warm, 0, 4.03, -17.05, 32, .03, .06, bevel=0)
    for x in np.arange(-14, 15, 4): s.spot((x, 4.4, -15.9), (x, 0, -16.9), 75, angle=60)

    # 天花：同心椭圆跌级，灯带藏在跌级里
    s.hide(*by(*range(24, 51)))
    oval = lambda r, k, y, n=128: [(r * math.cos(2 * math.pi * i / n), y, .3 + r * k * math.sin(2 * math.pi * i / n)) for i in range(n)]
    for (r, k), light in zip([(14.8, .93), (11.3, .9), (7.3, .85)], (warm, warm, cool)):
        s.sweep(plaster, oval(r, k, 15.55), [(-.75, 0), (.75, 0), (.75, .1), (.62, .1), (.62, .34), (-.62, .34), (-.62, .1), (-.75, .1)], closed=True)
        s.sweep(bronze, oval(r, k, 15.52), [(-.05, 0), (.05, 0), (.05, .04), (-.05, .04)], closed=True)
        for side in (-.66, .66): s.sweep(light, oval(r + side, k, 15.68), [(-.04, 0), (.04, 0), (.04, .05), (-.04, .05)], closed=True)
    s.box(plaster, 0, 16.4, 1, 37.2, .44, 38)
    for x in np.arange(-16, 17, 4):
        for z in np.arange(-13, 19, 4):
            if min(abs(math.hypot(x, (z - .3) / .9) - r) for r in (14.8, 11.3, 7.3)) < 1.1: continue
            s.lathe(bronze, [(.17, 0), (.2, .0), (.2, .05), (.15, .05)], (x, 16.13, z), 24); s.lathe(soft, [(.001, 0), (.13, 0), (.13, .02)], (x, 16.14, z), 20); s.spot((x, 16.08, z), (x, 0, z), 340, '#ffdfb8', 62, .8, .1)
    for side in (-1, 1): s.box(bronze, side * 17.45, 16, .1, .15, .16, 33.2); s.box(warm, side * 17.2, 16.05, .1, .1, .05, 33, bevel=0)

    # 落地窗：深色金属竖梃，外侧铝扣盖，薄玻璃
    s.hide(*by(*range(52, 66)), *by(*range(67, 81))); glass = s.glass(tint='#eef4f5')
    for side in (-1, 1):
        x = side * 18.35; s.box(glass, x, 7.75, .9, .02, 14.9, 32, bevel=0)['clear'] = 1; s.box(dark, x, .32, .9, .5, .65, 32.5); s.box(bronze, x - side * .27, .66, .9, .06, .04, 32.5); s.box(warm, side * 17.98, .6, .9, .05, .03, 32.5, bevel=0)
        for z in (-15, -11, -7, -3, 1, 5, 9, 13, 17): s.box(steel, x, 7.8, z, .34, 15.2, .1); s.box(alloy, x - side * .18, 7.8, z, .03, 15.2, .14)
        for z in (-13, -9, -5, -1, 3, 7, 11, 15): s.box(steel, x, 7.8, z, .12, 15.2, .05)
        for y in (3.15, 8.5, 13.8): s.box(steel, x, y, .9, .3, .12, 32.6)
        # 回廊横梁与立柱
        s.box(walnut, side * 17.4, 3.72, -.8, .5, .3, 26.4); s.box(bronze, side * 17.13, 3.84, -.8, .05, .05, 26.4); s.box(bronze, side * 17.13, 3.6, -.8, .05, .05, 26.4); s.box(warm, side * 17.05, 3.54, -.8, .05, .025, 26, bevel=0)
        for z in (-12, -6.6, -1.2, 4.2, 9.6, 15):
            s.box(slab, side * 17.4, 1.83, z, .56, 3.66, .6); s.box(dark, side * 17.4, .2, z, .78, .4, .82); s.box(bronze, side * 17.4, .43, z, .68, .05, .72); s.box(bronze, side * 17.4, 3.5, z, .68, .07, .72)
            s.box(bronze, side * 17.06, 2.2, z, .07, .95, .2); s.box(soft, side * 17.0, 2.2, z, .05, .82, .1, bevel=.01); s.point((side * 16.75, 2.2, z), 22)
    s.bring(items[142], walnut, .01)
    for i in (143, 144, 145): s.bring(items[i], bronze, 0)

    # 钟台：石材阶座配铜箍
    s.hide(*by(*range(81, 102)))
    def ring(mat, r, k, profile): o = s.lathe(mat, [(p * r, h) for p, h in profile], (0, 0, -4.76), 128); o.scale.y = k; return o
    ring(dark, 6.05, .565, [(1, 0), (1, .38), (.992, .42), (.97, .44)]); ring(bronze, 5.95, .563, [(1, .44), (1, .5), (.99, .52)]); ring(slab, 5.6, .549, [(1, .52), (1, .86), (.985, .9), (.985, .98), (.97, 1.005)])
    ring(warm, 5.66, .55, [(1, .5), (1, .53)])
    s.box(slab, 0, 1.55, -1.75, 6.15, 1.78, .52); s.box(dark, 0, .72, -1.72, 6.3, .16, .62); s.box(walnut, 0, 2.5, -1.78, 6.42, .1, .72); s.box(bronze, 0, 2.43, -1.78, 6.34, .04, .64); s.box(warm, 0, .82, -1.46, 6.04, .03, .05, bevel=0)
    s.box(bronze, 0, 1.58, -1.475, 5.85, 1.7, .03)
    for side in (-1, 1):
        x = side * 3.6; s.box(slab, x, 1.36, -4.51, 2.45, .95, 1.14); s.box(walnut, x, 1.89, -4.5, 2.66, .09, 1.34); s.box(bronze, x, 1.82, -4.5, 2.56, .04, 1.24); s.box(steel, x, 2.03, -4.6, 1.25, .2, .42); s.box(dark, x, .98, -4.51, 2.55, .12, 1.24)
    for x in (-.93, .93): s.lathe(bronze, [(.2, 0), (.2, .1), (.12, .16), (.095, .25), (.09, 2.6), (.13, 2.68), (.15, 2.8)], (x, 1.42, -5.07), 40); s.box(dark, x, 1.2, -5.07, .6, .42, .66)
    s.box(slab, 0, 1.2, -5.07, 2.72, .4, 1.28); s.box(bronze, 0, 4.27, -5.07, 2.5, .15, .34); s.box(walnut, 0, 4.36, -5.07, 2.3, .06, .3)
    for x in (-2.4, 0, 2.4): s.spot((x, 11, .5), (x, 1.6, -3.4), 900, '#ffe3bf', 34, .7, .15)

    # 三十二张交易席：做一套，按原位置摆放
    screens = [s.picture(f'终端{i}', s.screen_art(i), 2.6) for i in range(4)]
    def desk(pair):
        s.box(top, 0, 1.155, .07, 2.34, .055, 1.34, bevel=.02); s.box(black, 0, 1.12, .07, 2.26, .02, 1.26)
        for x in (-1.05, 1.05): s.box(walnut, x, .56, .02, .05, 1.1, 1.06); s.box(steel, x, .03, .02, .09, .06, 1.12)
        s.box(panel, 0, .62, -.38, 2.05, .92, .05); s.box(steel, 0, .15, -.38, 2.05, .04, .07); s.box(steel, .78, .56, .1, .42, .82, .7)
        for y in (.3, .57, .84): s.box(alloy, .78, y, .458, .18, .015, .02, bevel=.003)
        s.box(cool, 0, 1.1, -.41, 2.0, .02, .02, bevel=0)
        for x, screen in zip((-.57, .57), pair):
            s.box(black, x, 1.56, -.18, 1.0, .58, .03, bevel=.008); s.face(screen, x, 1.565, -.162, .965, .54); s.box(alloy, x, 1.36, -.22, .05, .36, .03); s.box(alloy, x, 1.19, -.2, .28, .012, .2, bevel=.004)
        s.box(steel, -.1, 1.195, .42, .5, .018, .17, bevel=.005)
        for r in range(4):
            for k in range(13): s.box(black, -.1 - .216 + k * .036, 1.21, .36 + r * .038, .03, .014, .031, bevel=.004)
        s.box(black, .3, 1.2, .43, .065, .028, .11, bevel=.012)
        s.box(black, -.86, 1.21, .4, .2, .04, .24, bevel=.01); s.box(black, -.92, 1.245, .4, .05, .035, .23, bevel=.012)
        s.box(s.mat('纸', '#d9d4c8', .8), .86, 1.188, .4, .22, .006, .3, bevel=0)
    def chair():
        s.box(fabric, 0, .56, 0, .56, .1, .54, bevel=.045); s.box(fabric, 0, .98, .27, .52, .62, .08, bevel=.035); s.box(steel, 0, .8, .325, .1, .5, .03); s.lathe(alloy, [(.03, 0), (.03, .3), (.05, .32)], (0, .2, 0), 20)
        for k in range(5): a = k * 2 * math.pi / 5; s.box(alloy, .16 * math.cos(a), .11, .16 * math.sin(a), .32, .035, .05, yaw=-a, bevel=.01); s.lathe(black, [(.03, 0), (.035, .03), (.03, .06)], (.31 * math.cos(a), .0, .31 * math.sin(a)), 14)
        for x in (-.3, .3): s.box(black, x, .8, .02, .05, .03, .3, bevel=.012); s.box(steel, x, .68, .1, .03, .22, .04)
    kits, seat = [s.group(lambda: desk(pair)) for pair in ((screens[0], screens[1]), (screens[2], screens[3]), (screens[1], screens[2]))], s.group(chair)
    for i, (m, c) in enumerate(zip(items[107]['mats'], items[109]['mats'][::2])):
        yaw = math.atan2(m[0, 2] / np.linalg.norm(m[:3, 2]), m[2, 2] / np.linalg.norm(m[:3, 2])); s.place(kits[i % 3], m[0, 3], 0, m[2, 3], yaw); s.place(seat, c[0, 3], 0, c[2, 3], yaw)
    # 屏幕墙的整体余光
    s.area((0, 9, -13), (0, 3, 6), (24, 8), 160, '#9fcbe8'); s.area((-15, 9, 2), (0, 2, 2), (8, 16), 80, '#9fcbe8'); s.area((15, 9, 2), (0, 2, 2), (8, 16), 80, '#9fcbe8')
    # 反照天花的上照光
    s.area((0, 12.5, .3), (0, 16, .3), 16, 260, '#ffd9ac')
    s.city(power=1.4)


KEEP = (102, 103, 104, 105, 106, 113, 114, 123, 124, 137, 146, 147)
