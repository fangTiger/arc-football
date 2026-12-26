"""邮局：橡木与墨绿的老式邮政大厅。"""
import auto, hall

LOOK = {'power': 5, 'key': 0.085}
# 推近和拖动时镜头会到的位置，这些位置看得到的面也要保留
EYES = [(-2.85, 4.09, 9.4), (.25, 4.64, 12)]
# 收信和寄信两个推近机位，各出一张侧图：机位、朝向、半宽半高的正切
SIDES = [((-2.85, 4.09, 9.4), (.69, 2.59, -2.9), (1.0, .56)), ((.25, 4.64, 12), (1.25, 2.2, -2), (1.0, .56))]


def build(s):
    I = s.items(); green = s.mat('墨绿漆', '#16332a', .36, 0, coat=.35); oak = s.mat('橡木', '#7a4b2c', tex='oak_veneer_01', scale=1.5, tint=.6, rough_mul=.75, coat=.2); brass = s.mat('黄铜', '#c4954e', .22, 1); stone = s.mat('米色大理石', '#bfae95', tex='marble_01', scale=3.2, tint=.6, rough_mul=.7); walls = s.mat('墙漆', '#6a5a45', tex='painted_plaster_wall', scale=2.4, tint=.95)
    s.look['paint'] = {'293b34': green, '2a3b34': green, '456359': green, '446259': green, '324a45': green, '37574f': green, 'c49e5e': brass, 'c49d5d': brass, '91826d': walls, 'a07c4f': brass}
    s.hide(I[0]); s.box(s.tiles('地面', 'marble_01', (1.4, 1.4), '#8b7d69', .75, .1, 5, second='#1d3029'), 0, -.1, 9.3, 24, .2, 32, bevel=0)
    for i in (4, 35, 46, 51, 52, 65, 68, 70, 156, 173): s.bring(I[i], oak)
    hall.grand(s, [*range(8, 27)], 22, -6.3, 24.9, 14, 6.6, walls, oak, brass, stone, None, (7.8,), 5.1, dado=green)
    s.pane(I[44])
    auto.dress(s)
    for x in (-3.7, .1, 3.9): s.spot((x, 5.4, -2.0), (x, 1, -3.6), 90, '#ffd9a4', 70)
    s.spot((-1.6, 9, 4.5), (-1.6, 1, 2.1), 420, '#ffdcb0', 40); auto.fill(s, .1); s.city()
