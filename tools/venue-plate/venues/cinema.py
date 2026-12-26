"""影院：酒红丝绒座椅、软包墙与巨幕。"""
import auto

LOOK = {'power': 5, 'key': .042}
# 推近和拖动时镜头会到的位置，这些位置看得到的面也要保留
EYES = [(0, 8.25, 14), (0, 8.4, 18)]


def build(s):
    I = s.items(); pad = s.mat('软包', '#2b161b', tex='velour_velvet', scale=.9, tint=.95, sheen=.02); dark = s.mat('暗墙', '#2a262d', tex='painted_plaster_wall', scale=2.6, tint=.95); red = s.mat('座椅绒', '#8e2236', tex='velour_velvet', scale=.6, tint=.9, sheen=.15); back = s.mat('椅背', '#4c1826', tex='velour_velvet', scale=.6, tint=.95, sheen=.1); brass = s.mat('黄铜', '#a8785c', .24, 1); shell = s.mat('椅壳', '#1c1a1e', .4)
    s.look['paint'] = {'3c3440': dark, '2c292f': dark, '3c3a49': s.mat('蓝灰板', '#33313f', tex='velour_velvet', scale=.9, tint=.9, sheen=.06), '584651': s.mat('台面', '#4a3230', tex='dark_wooden_planks', scale=1.8, tint=.5, rough_mul=.6), '936e5d': brass, '443645': pad, '513a4a': pad, '3b3749': pad, '562c3b': back, '934054': red, '2c282f': shell}
    s.bring(I[10], s.mat('地毯', '#4e1f2c', tex='dirty_carpet', scale=.9, tint=.95, bump=2), 0)
    s.add(s.mesh(I[16]), s.picture('银幕', I[16]['map'], 1.2), 0, s.extra, smooth=False)  # 银幕留给页面画，这里只取它的光
    auto.dress(s, skip=(16,), glow=10)
    s.area((0, 9.7, -13), (0, 3, 8), (28, 15), 620, '#c4d4ee')
    for side in (-1, 1):
        for z in range(-8, 20, 5): s.spot((side * 17.2, 3.4, z), (side * 18.4, 9, z), 110, '#ffb27c', 70)
        s.spot((side * 16, 17, -8), (side * 16.4, 1, -12), 260, '#ffcfa4', 34)
    for x in (-10, 0, 10):
        for z in (2, 9, 16): s.spot((x, 18, z), (x, 2, z), 190, '#ffd0a6', 60)
    auto.fill(s, .05, '#ffd8c0'); s.city()
