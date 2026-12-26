"""智能体公会：两层挑高的木格任务厅。"""
import auto, hall

LOOK = {'power': 5, 'key': 0.072}


def build(s):
    I = s.items(); concrete = s.mat('清水混凝土', '#7d776c', tex='brushed_concrete', scale=3.6, tint=.4); dark = s.mat('黑钢', '#22282a', .42, .7, brushed=True); alloy = s.mat('灰钢', '#56666e', .34, .85, brushed=True); wood = s.mat('胡桃木', '#6a4530', tex='american_walnut_veneer', scale=1.5, tint=.3, rough_mul=.75); brass = s.mat('黄铜', '#b48c56', .24, 1); leather = s.mat('皮沙发', '#6f402c', tex='fabric_leather_01', scale=.7, tint=.6, rough_mul=.8)
    s.look['paint'] = {'5b5852': concrete, '2d3130': dark, '546872': alloy, '715447': wood, '684d3d': wood, 'a9895b': brass, '43342c': leather, 'a68b6f': wood, '836257': leather, '665343': wood, 'a0835c': brass, '373836': dark, '6c6055': concrete, '93714f': brass, '746f64': concrete, '3d5258': alloy, '333b3a': dark, '6d554a': leather, '393936': dark, '435a51': s.mat('绿植', '#2f4a34', .6)}
    s.box(s.mat('地板', '#574132', tex='herringbone_parquet', scale=2.8, tint=.7, rough_mul=.6, coat=.12), 3.1, -.11, 13.2, 37, .2, 43, bevel=0); s.hide(I[0], I[114]); s.box(s.mat('地毯', '#4a2420', tex='dirty_carpet', scale=.9, tint=.9, bump=2), -.8, .012, 5.6, 11.9, .024, 11.8, bevel=.008)
    s.pane(I[105], I[128])
    auto.dress(s)
    hall.downlights(s, (-9, -1, 7, 15), (0, 8, 16, 24), 18.9, 620, angle=52, tint='#ffe2bc')
    for x in (-1.5, 4.4, 10.3): s.spot((x, 7.4, -1.6), (x, 1.4, -4.4), 130, '#ffd9a4', 60)
    for x in range(-9, 19, 4): s.spot((x, 18.6, -2), (x, 12, -7), 260, '#ffd9a6', 50)
    for x, z in ((-8, 1), (0, 6), (8, 1), (15, 8)): s.spot((x, 9, z + 3), (x, .6, z), 260, '#ffdcae', 50)
    s.area((20, 5, 7), (0, 2, 5), (20, 4), 120, '#a9c4e0'); auto.fill(s, .08); s.city(power=1.4)
