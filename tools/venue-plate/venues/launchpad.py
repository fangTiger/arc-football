"""发射台：总装厂房、火箭与控制席。"""
import auto, hall

LOOK = {'power': 5}


def build(s):
    I = s.items(); wall = s.mat('厂房板', '#545f62', tex='worn_corrugated_iron', scale=3.4, tint=.8); steel = s.mat('钢架', '#2b3336', .45, .75); white = s.mat('箭体白', '#d9d8d0', .26, .0, coat=.5); orange = s.mat('橙漆', '#c06a2c', .34, 0, coat=.3); alloy = s.mat('铝', '#8d979b', .3, .95, brushed=True); navy = s.mat('深蓝漆', '#1c2831', .36, .2, coat=.2)
    s.look['paint'] = {'b1b0a0': white, 'd88b51': orange, '546266': steel, '505a5d': steel, '283744': navy, '414a4c': wall, '859597': alloy, '886f58': orange, '334049': steel, '464f54': navy, '333f41': steel, '485653': alloy, '373f40': steel}
    s.hide(I[18]); s.box(s.tiles('地面', 'hangar_concrete_floor', (3.6, 3.6), '#5f625f', .4, .15, 5, .014, .07), 0, -.09, 8.8, 34, .2, 39, bevel=0)
    s.pane(I[12])
    auto.dress(s)
    hall.downlights(s, (-12, -4, 4, 12), (0, 8, 16, 24), 21.2, 800, tint='#f2ead8', angle=52)
    for a, b in (((-3, 3, 4), 130), ((-15, 3, 2), 90), ((-6, 17, 6), 240)): s.spot(a, (-10.5, 11, -6.4), b, '#eaf0f4', 60)
    s.point((-10.5, 1.4, -4), 60, '#ff9c50', .4)
    for x in (-5, 0, 5): s.spot((x, 7, 3.4), (x, 1, -1), 170, '#ffd9a6', 60)
    s.area((0, 15, 27), (0, 6, -8), (24, 10), 500, '#c6d8e6'); auto.fill(s, .08, '#dfe6ea'); s.city()
