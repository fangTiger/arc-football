"""夜市：雨后石板街、旧楼与灯笼。"""
import numpy as np
import auto, outdoor

LOOK = {'power': 5, 'key': .055, 'reach': 4000}


def build(s):
    I = s.items(); wood = s.mat('旧木', '#5a3a28', tex='dark_wooden_planks', scale=1.4, tint=.4); red = s.mat('朱漆', '#8e2f22', .36, 0, coat=.35); tile = s.mat('瓦', '#3a2f31', .5); brass = s.mat('灯笼架', '#b46a34', .3, .8)
    s.look['paint'] = {'63424c': tile, '3c2e32': wood, '753e37': red, '91403c': red, 'ad623e': brass, 'ffffff': wood}
    s.hide(I[0], I[1]); s.box(outdoor.wet(s, '石板街', 'patterned_paving_02', '#5a544e', 2.6, .45, .62, .5, 2.2), 0, -.1, -45, 34, .2, 120, bevel=0)
    s.hide(I[6]); walls = [s.mat('旧墙赭', '#9a7450', tex='grey_plaster', scale=2.8, tint=.85), s.mat('旧墙灰绿', '#647468', tex='grey_plaster', scale=2.8, tint=.85), s.mat('旧砖', '#7c4530', tex='brick_wall_10', scale=2.4, tint=.25), s.mat('旧墙米', '#a8977c', tex='grey_plaster', scale=2.8, tint=.8), s.mat('旧墙红', '#8a4e3c', tex='grey_plaster', scale=2.8, tint=.85)]
    for k, m in enumerate(I[6]['mats']): s.box(walls[(k * 3 + k // 5) % 5], m[0, 3], m[1, 3], m[2, 3], *(float(np.linalg.norm(m[:3, j])) for j in range(3)), bevel=0)
    # 二层窗：木框、暖光
    s.hide(I[7]); frame = s.mat('窗木', '#3c2720', .5)
    for k, m in enumerate(I[7]['mats']):
        x, y, z = m[:3, 3]; side = -np.sign(x); c = ('#ffb45e', '#ffd096', '#ff9d4c')[k % 3]; lit = k % 4 != 1; s.box(outdoor.room(s, '夜窗灯' + c, c, 2.2, 1.6) if lit else s.mat('暗窗', '#05080c', .05), x + side * .02, y, z, .06, 1.2, .74, bevel=0)
        s.boxes(frame, [(x + side * .06, y + d, z, .1, .07, .86) for d in (-.6, 0, .6)] + [(x + side * .06, y, z + d, .1, 1.26, .06) for d in (-.4, 0, .4)])
    auto.dress(s, city=True)
    for k, m in enumerate(I[3]['mats']):
        if k % 3 == 0: s.point((m[0, 3], m[1, 3] - .3, m[2, 3]), 44, '#ffab66', .22)
    for z in (4, -1.5, -6, -11, -16, -21):
        for side in (-1, 1): s.spot((side * 4.9, 3.0, z), (side * 5.9, .8, z), 50, '#ffd29a', 110, .9, .1); s.spot((side * 5.0, 2.7, z + 2.4), (side * 6.6, 2.2, z + 2.4), 24, '#ffc27c', 120)
    s.spot((0, 8, -22), (0, 8.8, -26.8), 220, '#ffcf96', 90); s.area((0, 26, 0), (0, 0, -10), 24, 1300, '#7d9ccc')
    # 牌楼外的远街，只作背景
    for k, (z, h) in enumerate(((-50, 10), (-64, 13), (-79, 11), (-94, 16))):
        for side in (-1, 1): outdoor.block(s, side * 12.2, z, 9, h + side, 13, walls[(k * 2 + (side > 0)) % 5], .5, 0, k * 2 + side)
        s.spot((0, 7, z), (0, 0, z), 420, '#ffbe7c', 120, .8, .3)
    outdoor.block(s, 0, -112, 30, 24, 10, walls[2], .5, 0, 31)
    s.area((0, 10, 20), (0, 2.5, -2), (16, 5), 260, '#9fb4dc')
    s.city(centre=(0, 0, -10), near=300, far=1700, count=1100, ground=-2, tall=190, power=1.0, fine=.8, haze=.6, lamps=.45)
