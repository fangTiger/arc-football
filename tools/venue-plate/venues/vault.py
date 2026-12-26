"""金库：拉丝钢圆门、铜箍与成排保管箱。"""
import auto, hall

LOOK = {'power': 5, 'key': 0.072}


def build(s):
    I = s.items(); steel = s.mat('拉丝钢', '#a9b0b2', .24, 1, brushed=True); mid = s.mat('炮铜钢', '#5b6466', .34, 1, brushed=True); dark = s.mat('深钢', '#23292b', .4, .85, brushed=True); frame = s.mat('钢架', '#2c3537', .42, .8); brass = s.mat('黄铜', '#c79a52', .2, 1); concrete = s.mat('混凝土', '#6d6a64', tex='brushed_concrete', scale=3.4, tint=.35); warm = s.glow('暖灯带', '#ffc98c', 12)
    s.look['paint'] = {'b0bfbf': steel, '576567': mid, '2a3838': dark, '3d4b4d': frame, 'c4aa72': brass, 'ffc282': warm, 'ac8952': s.glow('地标线', '#e0a860', 1.2)}
    s.hide(I[0], I[1], *(I[i] for i in (2, 3, 4))); s.box(s.tiles('地面', 'marble_01', (1.6, 1.6), '#5c5e60', .85, .12, 5, second='#34383b'), 0, -.1, 8, 34, .2, 36, bevel=0)
    for i in (2, 3, 4): s.add(s.mesh(I[i]), concrete, .02)
    s.box(concrete, 0, 13.6, -6.42, 26, 10.4, .5, bevel=0); s.panels(mid, 0, 14.4, -6.15, 24, 7.5, 6, 2, gap=.3); hall.shell(s, frame, -12.6, 12.6, 19.2, -13, 26)
    for x in range(-9, 10, 6): s.box(dark, x, 18.8, 9, .5, .8, 32)
    for z in range(-4, 26, 5): s.box(dark, 0, 18.7, z, 25, .9, .5)
    auto.dress(s, skip=(149, 150, 151))
    hall.downlights(s, (-9, -3, 3, 9), (1, 8, 15, 22), 18.6, 900, angle=60); s.area((0, 15.5, 9), (0, 19, 9), (18, 26), 420, '#ffe2bd')
    for x in (-5.5, 5.5): s.spot((x, 14, 4), (0, 6, -5), 900, '#ffe4c2', 46)
    for x in (-8.4, 6.8): s.spot((x, 7.4, -1), (x, 2, -5), 160, '#ffdcb0', 60)
    for z in range(-3, 22, 4):
        for side in (-1, 1): s.spot((side * 9.4, 7.6, z), (side * 12.3, 3.4, z), 60, '#ffd8a4', 80)
    s.area((0, 5, 16), (0, 5, -5), (14, 6), 160, '#cfe0ea'); auto.fill(s, .1); s.city()
