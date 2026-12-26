"""钥匙铺：胡桃木柜台、黄铜钥匙与人字拼地板。"""
import auto

LOOK = {'power': 5, 'key': 0.075}


def build(s):
    I = s.items(); wood = s.mat('胡桃木', '#5d3a24', tex='american_walnut_veneer', scale=1.4, tint=.3, rough_mul=.75, coat=.15); beam = s.mat('梁木', '#4a3120', tex='dark_wooden_planks', scale=1.8, tint=.5); green = s.mat('墨绿护墙', '#24453a', .36, 0, coat=.35); brass = s.mat('黄铜', '#c4924f', .22, 1); wall = s.mat('墙漆', '#8d8468', tex='painted_plaster_wall', scale=2.4, tint=.95)
    s.look['paint'] = {'2d443c': green, '496358': green, '395349': green, '52453a': beam, '6d5742': beam, '786045': brass, 'b6925e': brass, 'c89659': brass, '594236': wood, '88664a': wood, 'a68f6f': brass, '3d3d36': s.mat('顶板', '#5b5445', tex='painted_plaster_wall', scale=2.4, tint=.9), '49433d': wood, '86634f': s.mat('皮沙发', '#6b3a26', tex='fabric_leather_01', scale=.7, tint=.7, rough_mul=.8)}
    s.hide(I[0]); s.box(s.mat('地板', '#5a3c28', tex='herringbone_parquet', scale=2.0, tint=.7, rough_mul=.65, coat=.12), 0, -.1, 3.3, 25, .2, 17, bevel=0); s.bring(I[1], wall, 0)
    s.pane(I[55])
    auto.dress(s)
    for x, y, z in ((-7.3, 4.5, -.1), (-2.2, 5.0, 2.1), (3.8, 5.0, 2.1), (7, 4.5, .6)): s.spot((x, y, z), (x, 0, z), 150, '#ffd29a', 120, .9, .15)
    for x in (-8.6, -3, .9, 5.3): s.spot((x, 7.0, .2), (x, 3.4, -3.4), 110, '#ffdcae', 56)
    for x in (.3, 2.3): s.point((x, 1.62, 1.6), 5, '#ffe0b0', .05)
    s.area((0, 5.6, 4), (0, 9, 4), (20, 12), 60, '#ffdcb4'); auto.fill(s, .12); s.city()
