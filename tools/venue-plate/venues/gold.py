"""金店：酒红与黄铜的珠宝大厅。报价屏由页面实时绘制。"""
import auto, hall

LOOK = {'power': 5, 'key': 0.075}
KEEP = (38,)


def build(s):
    I = s.items(); wine = s.mat('酒红丝绒', '#4a1420', tex='velour_velvet', scale=.8, tint=.9, sheen=.6); wood = s.mat('乌木', '#3a2115', tex='black_walnut_veneer_01', scale=1.6, tint=.3, rough_mul=.7, coat=.25); brass = s.mat('黄铜', '#c8924a', .2, 1); stone = s.mat('暖大理石', '#b79a7e', tex='marble_01', scale=3.2, tint=.7, rough_mul=.7); walls = s.mat('墙漆', '#3f2622', tex='painted_plaster_wall', scale=2.4, tint=.95); steel = s.mat('保险柜钢', '#24262a', .32, .9, brushed=True); gold = s.mat('足金', '#f0b44c', .2, 1)
    s.look['paint'] = {'5e4a3e': walls, '5d493e': walls, 'b18447': brass, 'b28446': brass, 'efb743': gold, 'efb744': gold, '55222b': wine, '54222a': wine, '5a232d': wine, '59232d': wine, '201d20': steel, '1f1d1f': steel, 'a89280': stone}
    s.hide(I[0]); s.box(s.tiles('地面', 'marble_01', (1.6, 1.6), '#4a3a32', .8, .09, 5, second='#1d1614'), 0, -.1, 9.1, 28, .2, 33, bevel=0)
    # 贴着木纹图的件改用真木纹
    for i in (2, 4, 11, 37, 59, 65, 69, 79, 83, 93, 97): s.bring(I[i], wood)
    hall.grand(s, [*range(6, 31)], 26, -6.3 + .15, 25.2, 16.7, 8.2, walls, wood, brass, stone, None, (-1.9, 6.7), dado=wood)
    s.hide(I[31]); s.box(s.mat('地毯', '#5a1622', tex='dirty_carpet', scale=.9, tint=.95, bump=2), 0, .02, 9.2, 4.9, .04, 29.7, bevel=.01)
    s.panels(wood, 0, 4.2, -6.0, 25, 7.6, 10, 2)
    auto.dress(s)
    for x in (-7.7, 0, 7.7): s.spot((x, 8, 4.6), (x, 1.2, 1.8), 300, '#ffdca6', 44)
    for x in (-9, -4.5, 4.5, 9): s.spot((x, 8, 14.5), (x, 1.2, 12), 260, '#ffdca6', 50)
    for item in I:  # 展柜内的小灯
        d = item['hi'] - item['lo']; c = (item['hi'] + item['lo']) / 2
        if item['clear'] and not item['basic'] and d[1] < .1 and d[0] > 2 and d[2] > 1:
            for k in (-.3, 0, .3): s.point((c[0] + d[0] * k, c[1] - .12, c[2]), 7, '#ffe2b0', .05)
    auto.fill(s, .08); s.city()
