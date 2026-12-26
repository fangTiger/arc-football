"""公寓：高层石材立面、点灯的窗、雨后街口。"""
import math, random
import numpy as np
import auto, outdoor

LOOK = {'power': 5, 'key': .06, 'back': True, 'reach': 4000}
# 推近和拖动时镜头会到的位置，这些位置看得到的面也要保留
EYES = [*((x, y, 12.4) for x in (-16, 0, 16) for y in (8, 24, 40, 56, 72, 80))]
# 底图只拍到低区。更高的楼层按层高折回低区取色
FOLD = (32.77, 1.88)
TREES = [(-24, 8), (24, 8), (32, 9), (-31, 8), (-19, 53), (21, 54), (31, 52)]


def build(s):
    I = s.items(); lime = s.mat('石灰石', '#94866f', tex='marble_01', scale=4.2, tint=.7); grey = s.mat('灰石', '#5d6168', tex='grey_plaster', scale=3.4, tint=.7); stone = s.mat('线脚石', '#a2947c', tex='brushed_concrete', scale=2.4, tint=.6); frame = s.mat('窗框', '#1d2328', .4, .6); iron = s.mat('铁艺', '#20272a', .42, .8)
    s.look['paint'] = {'5d6470': grey, '556370': lime, '897f74': stone, '3d4b57': frame, '333d3f': iron, '464a4c': s.mat('铺装', '#6b6963', tex='brushed_concrete', scale=3, tint=.5), '716a60': stone, '3e4b5e': s.mat('远楼', '#2b3138', .7)}
    skip = [i['i'] for i in I if i['color'] in ('63745b', '544039', '63735b', '55423c')] + [10]
    s.hide(I[28], I[0], I[1]); s.box(outdoor.wet(s, '街面', 'asphalt_02', '#36383b', 4.2, .6, .5), 0, -.12, 34, 190, .2, 100, bevel=0)
    # 六百扇窗：多数暗着映出天光，其余是不同色温的室内灯
    r = random.Random(11); dark = s.mat('暗窗', '#060a10', .04); lit = [outdoor.room(s, '屋灯' + c, c, p * 1.5, .8) for c, p in (('#ffbe74', 1.5), ('#ffd6a0', 1.1), ('#ffe9cc', .9), ('#c6dcf0', .55), ('#ff9a52', .8))]; tints = np.array(I[10]['mesh']['tints']).reshape(-1, 3).max(1); groups, blinds = {}, []
    for m, t in zip(I[10]['mats'], tints):
        x, y, z = m[:3, 3]; w, h = np.linalg.norm(m[:3, 0]), np.linalg.norm(m[:3, 1]); k = r.randrange(5) if r.random() < .34 else -1; groups.setdefault(k, []).append((x, y, z, w, h, .03))
        if k >= 0 and r.random() < .55: q = r.uniform(.2, .6); blinds.append((x, y + h * (1 - q) / 2, z + .02, w, h * q, .02))
        elif k >= 0: side = r.choice((-1, 1)); blinds.append((x + side * w * .37, y, z + .02, w * .26, h, .02))
    for k, g in groups.items(): s.boxes(dark if k < 0 else lit[k], g)
    s.boxes(s.mat('窗帘', '#8a7a62', .9, glow='#e0a868', power=.12), blinds)
    auto.dress(s, skip=skip, glow=6); outdoor.shade_trees(s, 10.5, TREES)
    for m in I[35]['mats']: s.point((m[0, 3], 6.0, m[2, 3]), 420, '#ffc683', .2)
    for x in np.arange(-17.4, 18, 3.5): s.spot((x, 4.6, 7.2), (x, 26, 5.2), 2600, '#ffd9a6', 44)
    s.area((0, 3.4, 9), (0, 0, 11), (24, 2), 200, '#ffdcae'); s.area((0, 3.2, 6.6), (0, 0, 6.6), (24, 2), 120, '#ffe0b4')
    for x in (-60, -30, 30, 60): s.spot((x, 14, 40), (x * .8, 0, 30), 1500, '#ffc27c', 100)
    # 街口两侧的老楼
    brick, cream = s.mat('楼砖', '#6e4030', tex='brick_wall_10', scale=2.6, tint=.3), s.mat('楼米', '#80745f', tex='grey_plaster', scale=3, tint=.7)
    for k, (x, w, h, m) in enumerate(((-32, 20, 26, brick), (-53, 21, 34, cream), (-75, 21, 23, brick), (32, 20, 30, cream), (53, 21, 24, brick), (75, 21, 36, cream))): outdoor.block(s, x, -6, w, h, 16, m, .4, 0, k + 20, shop=True)
    # 停在路边的车换成街景车模
    for i in range(47, 72): s.hide(I[i])
    for x, z, p, k, yaw in ((15.9, 14.8, 'hatch', 2, 1.5708), (-18.3, 45.7, 'suv', 0, 1.5708), (17.4, 45.8, 'sedan', 1, -1.5708)): s.place(outdoor.car(s, p, k), x, 0, z, yaw)
    s.area((0, 90, 70), (0, 20, 0), 90, 42000, '#8aa2c8'); s.city(centre=(0, 0, -30), near=300, far=1900, count=1100, ground=-1, tall=230, power=1.1, fine=.9, haze=.6, lamps=.5)
