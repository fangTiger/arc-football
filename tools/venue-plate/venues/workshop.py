"""合约工坊：整洁的机房与装配间。"""
import auto, hall

LOOK = {'power': 5}


def build(s):
    I = s.items(); teal = s.mat('机柜漆', '#2f4a50', .36, .3, coat=.3); dark = s.mat('深灰钢', '#22292d', .42, .6, brushed=True); wood = s.mat('橡木', '#a9733f', tex='oak_veneer_01', scale=1.4, tint=.4, rough_mul=.8); brown = s.mat('胡桃木', '#6b4229', tex='american_walnut_veneer', scale=1.4, tint=.35); alloy = s.mat('铝', '#8f9a9d', .3, .95, brushed=True); wall = s.mat('墙面', '#4b5a5c', tex='brushed_concrete', scale=3.2, tint=.6)
    s.look['paint'] = {'648589': alloy, '364a53': teal, '253139': dark, 'c08b46': wood, '976349': brown, '467b7f': s.mat('青漆', '#2f6d70', .32, .1, coat=.4), 'a9854d': wood, 'a97456': brown, '42545a': wall, '778a86': alloy, '2f3d3f': dark}
    s.hide(I[20], I[19]); s.box(s.tiles('地面', 'hangar_concrete_floor', (3, 3), '#565c5a', .45, .16, 4.5, .012, .06), 0, -.09, 4, 32, .2, 34, bevel=0)
    hall.shell(s, wall, -14.2, 14.2, 8.8, -7.4, 21); s.box(dark, 0, 9.0, 6, 30, .2, 30, bevel=0)
    for x in range(-12, 13, 4): s.box(dark, x, 8.6, 6, .25, .5, 28)
    s.pane(I[14])
    auto.dress(s, skip=(21,))
    s.bring(I[21], s.mat('工位垫', '#2b3331', tex='rough_linen', scale=.6, tint=1), 0)
    tube = s.glow('灯管', '#e9f3f4', 14)
    for x in (-8, 0, 8):
        for z in (1, 7, 13): s.box(dark, x, 8.25, z, .34, .1, 3.4); s.box(tube, x, 8.18, z, .16, .04, 3.2, bevel=0); s.area((x, 8.1, z), (x, 0, z), (.5, 3.2), 80, '#f0f2ea')
    for x, z in ((-5.4, -.1), (4.4, 2.8), (-3, -5.4), (4.4, -2), (-10, -4)): s.spot((x, 7.8, z + 2.4), (x, 1, z), 130, '#ffd9a4', 60)
    auto.fill(s, .12, '#eef0ea'); s.city()
