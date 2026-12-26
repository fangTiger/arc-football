"""汇兑行：米色石灰石、墨绿大理石与黄铜的老派柜台大厅。"""
import auto

LOOK = {'power': 5, 'key': 0.09}
# 推近和拖动时镜头会到的位置，这些位置看得到的面也要保留
EYES = [(-.3, 4.3, 13.9)]


def build(s):
    I = s.items(); lime = s.mat('石灰石', '#b9a68a', tex='marble_01', scale=3.6, tint=.55, rough_mul=.85); green = s.mat('墨绿大理石', '#1d3a30', tex='marble_01', scale=2.4, tint=.8, rough_mul=.45, coat=.3); cream = s.mat('墙漆', '#a8906c', tex='painted_plaster_wall', scale=2.6, tint=.9); brass = s.mat('黄铜', '#c08a48', .22, 1); wood = s.mat('桃心木', '#5a321f', tex='black_walnut_veneer_01', scale=1.6, tint=.4, rough_mul=.7, coat=.25)
    s.look['paint'] = {'c6995c': brass, 'd8b480': brass, 'ab7c44': wood, '252b2f': wood}
    for i, m in ((5, cream), (7, green), (9, lime), (15, lime)): s.bring(I[i], m)
    for i in (0, 19, 20, 21): s.hide(I[i])
    s.box(s.tiles('地面', 'marble_01', (1.5, 1.5), '#a8977c', .7, .09, 5, second='#20372f'), 0, -.1, 7.4, 25, .2, 25, bevel=0)
    s.box(s.mat('地毯', '#1d3a34', tex='dirty_carpet', scale=.9, tint=.95, bump=2), -2.2, .012, 4.6, 12.7, .024, 7.6, bevel=.008)
    auto.dress(s)
    for x in (-7.2, -3.8, -.5, 2.8): s.spot((x, 6.4, 1.6), (x, 1, -.2), 60, '#ffdcae', 58)
    s.spot((6.9, 7.5, 1), (6.9, 1.2, -5), 90, '#ffd9a8', 50); auto.fill(s, .12); s.city()
