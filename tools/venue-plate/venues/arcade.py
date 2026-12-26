"""街机厅：霓虹、亮面地毯与成排街机。"""
import auto, hall

LOOK = {'power': 5}
# 推近和拖动时镜头会到的位置，这些位置看得到的面也要保留
EYES = [*((x + 1.04, 2.62, .95) for x in (-5.5, -3.7, -1.9, 0, 1.9, 3.7, 5.5)), (8.7, 2.62, 1.6)]


def build(s):
    I = s.items(); wall = s.mat('墙面', '#2b2740', tex='painted_plaster_wall', scale=2.4, tint=.95); trim = s.mat('踢脚', '#5b3c58', .34, .1, coat=.4)
    s.look['paint'] = {'2c2a3e': wall, '503b51': trim, '674058': s.mat('铜紫', '#7a4a66', .28, .9), '31384e': s.mat('机身蓝', '#2a3350', .3, 0, coat=.5), '86513b': s.mat('屋台木', '#8a4d30', tex='oak_veneer_01', scale=1.4, tint=.55), '57342c': s.mat('屋台底', '#5a3424', tex='american_walnut_veneer', scale=1.4, tint=.5)}
    auto.dress(s, glow=9)
    s.box(s.mat('外延地毯', '#3a2c4a', tex='dirty_carpet', scale=.9, tint=.95), 0, -.11, 13, 24, .2, 8.0, bevel=0)
    hall.shell(s, wall, -11.8, 11.8, 4.9, -5.9, 20)
    for x, c in ((-7.5, '#ff5fae'), (-2.5, '#7a7bff'), (2.5, '#4fd6ff'), (7.5, '#ff7ad0')): s.area((x, 4.5, 1.5), (x, 0, 1.5), (4, 9), 60, c)
    for x in (-5.5, -3.7, -1.9, 0, 1.9, 3.7, 5.5): s.spot((x, 4.3, -.6), (x * .98, 1.1, -3.4), 34, '#ffe6d2', 70)
    s.spot((8.3, 4.3, -.8), (8.3, 1.2, -4), 60, '#ffb070', 70); s.spot((6, 4.4, 3.4), (6, .8, 2), 60, '#e6f2ff', 60); s.spot((-4, 4.4, 3.4), (-4, .5, 1.8), 50, '#ffe6f2', 70)
    auto.fill(s, .15, '#d9c8ff', 4.4); s.city()
