"""借贷行：墨绿护墙与大理石的老银行大厅。玻璃水箱与文字牌由页面实时绘制。"""
import auto, hall

LOOK = {'power': 5, 'key': 0.085}


def build(s):
    green = s.mat('墨绿护墙', '#14291f', .34, 0, coat=.4); wood = s.mat('桃心木', '#4a2a1b', tex='black_walnut_veneer_01', scale=1.6, tint=.45, rough_mul=.75, coat=.2); brass = s.mat('黄铜', '#c08a4a', .22, 1, brushed=False); stone = s.mat('米色大理石', '#b7a68f', tex='marble_01', scale=3.2, tint=.55, rough_mul=.75); walls = s.mat('墙漆', '#27352c', tex='painted_plaster_wall', scale=2.4, tint=.95)
    s.look['paint'] = {'443530': wood, '252e2e': green, '252f2f': green, '3c534c': green, '324540': green, '634c3d': wood, '827250': brass, '817250': brass, 'b99762': brass, '8a8275': stone, 'a5967d': stone, 'a6967d': stone, '29383a': walls}
    s.hide(s.items()[0]); s.box(s.tiles('地面', 'marble_01', (1.7, 1.7), '#9a9284', .75, .1, 5, second='#18221e'), 0, -.1, 10.4, 34, .2, 36.5, bevel=0)
    hall.grand(s, range(38, 69), 32, -7.6, 28.6, 17.7, 8.9 + .2, walls, wood, brass, stone, None, (-1.8, 7.3, 16.4), dado=green)
    for i in (73,): s.hide(s.items()[i])
    auto.dress(s)
    # 正面与右侧的窗洞都换成映着夜城的玻璃
    night = s.night()
    s.add(s.mesh(s.items()[73]), night, 0, smooth=False)
    s.spots = [s.spot((x + d, 7.9, -4.6), (x + d, 1, -1.8), 120, '#ffdcae', 55) for x in (-8, 0, 8) for d in (-1.8, 0, 1.8)]
    auto.fill(s, .1); s.city()
