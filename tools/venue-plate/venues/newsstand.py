"""报刊亭：雨后街角、临街楼与暖灯小亭。"""
import auto, outdoor

LOOK = {'power': 5, 'key': .055}
TREES = [(-6.75, -3.4, .3), (6.4, -4.1, .3), (12.6, -3.5, .3)]


def build(s):
    I = s.items(); green = s.mat('亭漆绿', '#17332d', .3, .1, coat=.5); red = s.mat('亭檐红', '#a04a2c', .36, 0, coat=.3); alloy = s.mat('铝件', '#8b9691', .3, .9, brushed=True); brass = s.mat('黄铜', '#a8854a', .26, 1); wood = s.mat('木件', '#7d5436', tex='oak_veneer_01', scale=1.1, tint=.45)
    s.look['paint'] = {'2a403f': green, '374b48': green, '537776': s.mat('内壁', '#4a6f6a', .4, .2), 'a65c40': red, 'a35945': red, '97a59d': alloy, 'a68a62': brass, '937554': wood, 'c1ac86': s.mat('纸本', '#b8a988', .75), 'e1caa1': s.mat('纸本2', '#d2c3a2', .75)}
    s.hide(I[0], I[1], I[2], *(I[i] for i in range(20, 40))); s.box(outdoor.wet(s, '路面', 'asphalt_02', '#36383b', 3.6, .6, .55), 0, -.3, 12, 160, .2, 60, bevel=0)
    s.box(outdoor.pave(s), 0, -.1, 0, 90, .2, 11, bevel=0); s.box(s.mat('路缘石', '#8b887f', tex='brushed_concrete', scale=1.6, tint=.35), 0, -.09, 5.55, 90, .24, .24, bevel=.03); s.box(outdoor.wet(s, '后街', 'asphalt_02', '#36383b', 3.6, .6, .55), 0, -.2, -12, 160, .2, 14, bevel=0); s.box(outdoor.pave(s), 0, -.08, -16, 160, .2, 4.4, bevel=0)
    brick, stone, cream = s.mat('楼砖', '#6e4030', tex='brick_wall_10', scale=2.6, tint=.3), s.mat('楼石', '#77705f', tex='painted_plaster_wall', scale=3, tint=.8), s.mat('楼灰', '#5a6068', tex='grey_plaster', scale=3, tint=.7)
    for k, (x, w, h, m) in enumerate(((-37, 14, 21, cream), (-24.5, 11, 17, brick), (-13, 11.5, 14, stone), (-1.2, 11.6, 11.5, brick), (11, 12.4, 17.5, cream), (23.5, 12, 14.5, stone), (36, 13, 22, brick))): outdoor.block(s, x, -21.4, w, h, 7, m, .42, 0, k, shop=True)
    shop = [outdoor.room(s, '橱窗' + c, c, 2.0, 1.5) for c in ('#ffc98a', '#ffe2b8', '#bfe0ea')]; steel = s.mat('窗框', '#191c20', .45, .4)
    for k in range(18): x = -40 + k * 4.7; s.box(shop[k % 3], x, 1.55, -17.86, 3.3, 2.3, .06, bevel=0); s.boxes(steel, [(x + d, 1.55, -17.8, .08, 2.4, .1) for d in (-1.65, 0, 1.65)] + [(x, y, -17.8, 3.4, .08, .1) for y in (.38, 2.72)]); s.spot((x, 3.2, -17.2), (x, 0, -15), 60, '#ffd6a0', 130)
    auto.dress(s, skip=[i['i'] for i in I if i['color'] in ('435c4b', '544944')], glow=8)
    outdoor.shade_trees(s, 5.4, TREES)
    s.area((0, 3.25, -.2), (0, 0, -.2), (6.6, 2.8), 60, '#ffe2b0'); s.area((0, 3.3, 2.5), (0, 0, 3.4), (7.4, .3), 40, '#ffdca6')
    for x, z in ((-12, -4.4), (6, 1.4), (17, 3.8), (-17, 3.8)): s.spot((x, 5.6, z), (x + .6, 0, z + 1), 420, '#ffc27c', 120, .8, .15)
    for p, k, x, z, yaw in (('sedan', 1, -14, 8.6, 1.5708), ('hatch', 0, 15.5, -9, -1.5708), ('suv', 3, -9.5, -11.6, 1.5708), ('sedan', 4, 4.2, -11.4, 1.5708)): s.place(outdoor.car(s, p, k), x, -.2 if z > 0 else -.1, z, yaw)
    s.area((4, 30, 14), (0, 0, -4), 30, 2400, '#7f9ed0'); s.city(centre=(0, 0, -20), near=60, far=900, count=620, ground=-1, tall=170, power=1.0, haze=.6, lamps=.5, fine=.8)
