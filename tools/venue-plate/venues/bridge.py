"""跨链桥：雨后桥面、收费岛与对岸城市。桥面接进城里的大道，过桥车辆由页面实时绘制。"""
import math
from stage import orbit
import auto, coast, outdoor

LOOK = {'power': 5, 'key': .05, 'back': 232, 'reach': 5000}  # back：对岸离机位的米数，拖动时与桥头对齐
SHORE = -172  # 桥头落在这里
# 推近和拖动时镜头会到的位置，这些位置看得到的面也要保留
EYES = [*orbit((-.8, 18.4, 53), (.1, 2.2, 0), .2, 2.5), *((x, 8, z) for x in (-13, 0, 13) for z in (21, 40))]


def edge(x):
    """岸线：桥头略向海里伸出，两侧缓缓退成海湾。"""
    return SHORE - 46 * (1 - math.exp(-(x / 330) ** 2)) - 7 * math.sin(x / 88) * (1 - math.exp(-(x / 90) ** 2))


def build(s):
    I = s.items(); steel = s.mat('桥钢', '#33454f', .4, .7); light = s.mat('银灰钢', '#8a989f', .34, .8, brushed=True); dark = s.mat('深钢', '#1c242a', .45, .6); yellow = s.mat('警示黄', '#d09a24', .38, 0, coat=.3); kerb = s.mat('路缘石', '#8d8a80', tex='brushed_concrete', scale=2.4, tint=.4); road = outdoor.wet(s, '桥面', 'asphalt_02', '#34363a', 4.2, .7, .5, .6)
    s.look['paint'] = {'374a57': steel, '2a3c4b': steel, '7b91a2': light, 'bbc0bb': light, '18222a': dark, 'edbc3a': yellow, 'b5b6a2': kerb, '596a65': s.mat('边坡', '#26302a', tex='brushed_concrete', scale=5, tint=.9), 'afb4a2': s.mat('标线', '#c9c8bd', .55)}
    s.hide(I[0], I[49], I[50], I[54], I[61], I[72], I[73], I[1])
    for k in (57, 62, 66, 68): s.keep(I[k], lambda at, size: at[2] > SHORE)  # 原来的小岛和岛上的楼由整片海岸取代
    outdoor.water(s, 0, -5.9, SHORE / 2 + 155, 500, 310 - SHORE, wave=1.3); outdoor.water(s, 0, -5.96, -1500, 6000, 3400, where=s.far)  # 后一片只进背景，把水面接到地平线
    s.boxes(road, [(3, -.06, 45.5, 45.6, .1, 78), (0, -.06, -66, 39.6, .1, 146), (0, -.06, -157, 30, .1, 36)]); s.boxes(s.mat('桥体', '#4a4d4e', tex='brushed_concrete', scale=4, tint=.6), [(3, -1.0, 45.5, 46.6, 1.7, 78), (0, -1.0, -66, 40.4, 1.7, 146), (0, -1, -157, 31, 1.7, 36)])
    line = s.mat('白漆', '#d5d4ca', .5); s.boxes(line, [(-19.2 + 6.4 * k, .004, z, .16, .012, 3.2) for k in range(1, 7) for z in range(12, 84, 7)] + [(x, .004, 47, .18, .012, 74) for x in (-19.2, 25.6)] + [(-16 + 6.4 * k, .004, 10.2, 5.2, .012, .45) for k in range(7)])
    for k in range(7):
        for z in (24, 45): x = -16 + 6.4 * k; s.box(line, x, .004, z, .18, .012, 2.6, bevel=0); s.boxes(line, [(x - .28, .004, z - 1.15, .16, .012, 1.0)], -.6); s.boxes(line, [(x + .28, .004, z - 1.15, .16, .012, 1.0)], .6)
    auto.dress(s, skip=(86, 87, 88), glow=6)
    for x in (-12.8, -6.4, 0, 6.4, 12.8, 19.2):
        for z in (-6, 0): s.spot((x, 5.9, z), (x, 0, z), 190, '#fff0d4', 110, .8, .3)
    for z in (20, 40, 60, 78):
        for x in (-18.4, 24.4): s.spot((x, 9, z), (x * .5, 0, z - 3), 900, '#ffc27c', 96, .8, .25)
    for z in range(-16, -170, -18):
        for x in (-17, 17): s.spot((x, 9, z), (x * .4, 0, z), 620, '#ffc27c', 100, .8, .25)
    for x in (-19, 19):
        for z in (-55, -110): s.spot((x, 1, z + 6), (x, 24, z), 1500, '#ffdcb4', 40)
    s.area((0, 80, 40), (0, 0, -10), 90, 16000, '#6f8fc0')
    coast.city(s, edge)
