"""画廊：深色展墙、人字拼地板与逐幅画灯。"""
import auto, hall

LOOK = {'power': 5, 'key': 0.075, 'view': 1.4}


def build(s):
    I = s.items(); wall = s.mat('展墙', '#54484d', tex='painted_plaster_wall', scale=2.6, tint=.95); wood = s.mat('胡桃木', '#5e3c28', tex='american_walnut_veneer', scale=1.5, tint=.3, rough_mul=.75); brass = s.mat('黄铜', '#b9854a', .24, 1); dark = s.mat('深墙', '#2a262c', tex='painted_plaster_wall', scale=2.6, tint=.95); green = s.mat('丝绒', '#2c4c46', tex='velour_velvet', scale=.8, tint=.9, sheen=.5)
    s.look['paint'] = {'524951': wall, '393038': dark, '1c2129': s.mat('黑钢', '#1c1f24', .4, .8), '523d35': wood, '694a3a': wood, '33313a': dark, '443b45': s.mat('顶板', '#5a525a', tex='painted_plaster_wall', scale=2.6, tint=.95), 'ab7f52': brass, '948375': s.mat('石座', '#a3988a', tex='marble_01', scale=2.4, tint=.6), '3c5757': green}
    s.hide(I[173], I[174]); s.box(s.mat('地板', '#4f3a2c', tex='herringbone_parquet', scale=2.4, tint=.75, rough_mul=.6, coat=.15), 0, -.1, 8, 39, .2, 38, bevel=0)
    q = I[174]; c, z = (q['lo'] + q['hi']) / 2, q['hi'] - q['lo']; s.box(s.mat('地毯', '#34463c', tex='dirty_carpet', scale=.9, tint=.95, bump=2), c[0], .012, c[2], z[0], .024, z[2], bevel=.008)
    hall.shell(s, dark, -17.9, 19, 9.2, -10.2, 26)
    s.pane(I[182])
    auto.dress(s, city=True)
    for m in I[6]['mats']:
        x, y, w = m[0, 3], m[1, 3], m[2, 3]; s.spot((x * .93, min(y + 1.7, 5.0), w + 1.5), (x, y - .1, w), 14, '#ffe2bd', 58)
    for x, w in ((-12.3, .5), (-6.1, -2.8), (0, -4), (6.1, -2.8), (12.3, .5)): s.spot((x * .86, 8.4, w + 1.5), (x, 2, w - 3.6), 150, '#ffe0b8', 60)
    hall.downlights(s, (-10, 0, 10), (4, 10, 16), 8.7, 170, angle=70, tint='#fff0dc'); s.area((0, 6.6, 9), (0, 9, 9), (30, 26), 160, '#ffe6cc')
    for x, w in ((4.6, 9.9), (-5, 9.9), (12, 9.9)): s.spot((x, 8.5, w + 2), (x, 1.3, w), 160, '#ffdcae', 40)
    auto.fill(s, .1); s.city(power=1.6)
