"""造币厂：红砖、桁架与重型压机的老厂房。"""
import math
from stage import orbit
import auto, hall

LOOK = {'power': 5}
# 推近和拖动时镜头会到的位置，这些位置看得到的面也要保留
EYES = [*orbit((-7.3, 11.1, 35.5), (-3, 8.9, -7.8), .22, 2.1), (-9.8, 6.5, 11.6), (8.6, 8, 11), (17, 5.5, 10.4), (-8.6, 8.8, 23)]

# 铸币、熔炼和 EURC 三个推近机位，各出一张侧图：机位、朝向、半宽半高的正切
SIDES = [((-9.8, 6.5, 11.6), (-12.3, 5.8, -3.8), (1.0, .56)), ((8.6, 8, 11), (12.8, 6.5, -7), (1.0, .56)), ((17, 5.5, 10.4), (20.8, 3, -2.2), (1.0, .56))]

# 拖到极限时地面左下角会露出来，画幅比默认更宽
HALF = (1.36, .74)


def build(s):
    I = s.items(); brick = s.mat('厂房砖', '#6e3a2a', tex='brick_wall_10', scale=2.6, tint=.35); sheet = s.mat('厂房板', '#4c5a5e', tex='worn_corrugated_iron', scale=3.0, tint=.6); truss = s.mat('桁架', '#2f3a40', .5, .7); steel = s.mat('深钢', '#30363a', .38, .85, brushed=True); green = s.mat('机床绿', '#3f6258', .3, .1, coat=.35); bright = s.mat('光面钢', '#aab2b6', .22, 1, brushed=True); brass = s.mat('黄铜', '#c8931e', .22, 1); coin = s.mat('铜坯', '#c07c34', .28, 1); belt = s.mat('皮带', '#17191b', .62)
    s.look['paint'] = {'3d4348': steel, '333c46': truss, '527168': green, 'a1acb6': bright, 'a6acb2': bright, 'c8931e': brass, 'b88822': s.mat('地标线', '#c08a22', .5), '1b1c1e': s.mat('屋面', '#2c3134', tex='worn_corrugated_iron', scale=3, tint=.85), '7c221d': s.mat('红管', '#8c2a20', .35, 0, coat=.4), 'c8b7a7': s.mat('炉壁', '#9c8a78', .6), '3d2317': steel}
    s.hide(*(I[i] for i in (0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 163)))
    s.box(s.tiles('地面', 'hangar_concrete_floor', (4.5, 4.5), '#6a6862', .35, .2, 5, .02, .08), 0, -.1, 8.5, 62, .2, 63, bevel=0)
    s.box(sheet, 0, 14.5, -22.2, 61, 23, .3, bevel=0); s.boxes(brick, [(-19.9, 3.5, -22, 20.4, 7, .4), (-4.75, 3.5, -22, 3.1, 7, .4), (1.5, 3.5, -22, 2.6, 7, .4), (18.1, 3.5, -22, 23.8, 7, .4)])
    s.box(s.mat('混凝土线', '#8b867c', tex='brushed_concrete', scale=2.5, tint=.4), 0, 7.1, -21.9, 60, .3, .7); night = s.night(.8)
    s.box(night, 0, 18.75, -22.0, 60, 4.9, .1, bevel=0)
    for k in range(41): s.box(truss, -30 + k * 1.5, 18.75, -21.9, .22 if k % 4 == 0 else .07, 5.1, .14, bevel=0)
    for y in (16.25, 17.5, 18.75, 20, 21.25): s.box(truss, 0, y, -21.9, 60, .2 if y in (16.25, 21.25) else .07, .16, bevel=0)
    for side in (-1, 1):
        x = side * 30.1; s.box(sheet, x + side * .1, 14.5, 8.5, .3, 23, 62, bevel=0); s.box(brick, x, 3.5, 8.5, .5, 7, 62, bevel=0); s.box(night, x - side * .15, 18.75, 8.5, .1, 4.9, 61, bevel=0)
        for k in range(42): s.box(truss, x - side * .25, 18.75, -22 + k * 1.5, .14, 5.1, .22 if k % 4 == 0 else .07, bevel=0)
        for y in (16.25, 17.5, 18.75, 20, 21.25): s.box(truss, x - side * .25, y, 8.5, .16, .2 if y in (16.25, 21.25) else .07, 61, bevel=0)
    auto.dress(s)
    for m in I[41]['mats']: s.spot((m[0, 3], 20.9, m[2, 3]), (m[0, 3], 0, m[2, 3]), 1100, '#ffdfae', 78, .7, .3)
    s.point((13.2, 6.4, -8), 260, '#ff8a3a', .8); s.spot((13.2, 11.5, -8), (13.2, 3, -8), 300, '#ff9c50', 90)
    for m in I[73]['mats']: s.point((m[0, 3], 3.2, m[2, 3]), 40, '#ff9a50', .4)
    for x, z in ((-13, 1.5), (-22.7, -4), (-1, -9)): s.spot((x, 14, z + 7), (x, 4, z - 5), 700, '#ffe8cc', 50)
    s.area((0, 17, 34), (0, 5, -10), (40, 10), 900, '#c3d6ea'); auto.fill(s, .1); s.city(power=1.5)
