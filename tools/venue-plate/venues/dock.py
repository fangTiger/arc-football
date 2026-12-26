"""码头：湿亮的堆场、波纹箱与靠泊货轮。箱子随船期变动的部分由页面实时绘制。"""
import math
import numpy as np
import auto, outdoor

LOOK = {'power': 5, 'key': .06}


def box_kit(s, name, colour):
    """波纹钢集装箱：竖向瓦楞、角柱、门杆。"""
    skin = s.mat(name, colour, .42, .1, coat=.15); post = s.mat(name + '柱', [v * .7 for v in colour], .45, .2); bar = s.mat('门杆', '#8c8f8e', .4, .8)
    def build():
        w, h, d = .69, .51, 1.39; ribs = []
        s.box(skin, 0, 0, 0, w * 2 - .05, h * 2 - .06, d * 2 - .05, bevel=0)
        for i in range(17): z = -d + .12 + i * (2 * d - .24) / 16; ribs += [(x * (w - .018), 0, z, .03, h * 2 - .12, .085) for x in (-1, 1)] + [(0, h - .022, z, w * 2 - .1, .03, .085)]
        for i in range(8): ribs.append((-w + .12 + i * (2 * w - .24) / 7, 0, -d + .018, .08, h * 2 - .12, .03))
        s.boxes(skin, ribs); s.boxes(post, [(x * (w - .02), 0, z * (d - .02), .06, h * 2, .06) for x in (-1, 1) for z in (-1, 1)] + [(x * (w - .02), y * (h - .02), 0, .05, .05, d * 2) for x in (-1, 1) for y in (-1, 1)] + [(0, y * (h - .02), z * (d - .02), w * 2, .05, .05) for y in (-1, 1) for z in (-1, 1)])
        s.boxes(bar, [(x, 0, d - .005, .018, h * 1.8, .03) for x in (-.42, -.16, .16, .42)] + [(0, 0, d - .012, .014, h * 1.8, .02)])
    return s.group(build)


def build(s):
    I = s.items(); steel = s.mat('深钢', '#262d32', .45, .6); crane = s.mat('岸吊橙', '#b8612a', .38, .1, coat=.3); hull = s.mat('船体蓝', '#1f3a4c', .32, .1, coat=.3); white = s.mat('船楼白', '#b9b6aa', .4); yellow = s.mat('地标黄', '#c08a2c', .6); shed = s.mat('库房板', '#3f4c55', tex='worn_corrugated_iron', scale=2.6, tint=.85)
    s.look['paint'] = {'aa744d': crane, 'bd8d59': crane, '333c43': steel, '2d3237': steel, '3c5767': hull, '67423c': s.mat('水线红', '#6a2a22', .5), 'a5a296': white, '817c72': white, 'ad8847': yellow, 'a48a58': yellow, 'b4995a': yellow, '333f4a': shed, '2a3642': steel, '455963': steel, '353c44': s.mat('码头沿', '#5c5a55', tex='brushed_concrete', scale=3, tint=.4), 'a49974': s.mat('木托', '#8a6a42', tex='oak_veneer_01', scale=1, tint=.4)}
    s.hide(I[0], I[16], I[110]); outdoor.water(s, -20, -.8, -60, 700, 700)
    s.box(outdoor.wet(s, '堆场', 'hangar_concrete_floor', '#5b5a56', 5, .4, .46), 16, .0, 1, 44, .1, 57, bevel=0); s.boxes(s.mat('板缝', '#23231f', .8), [(x, .052, 1, .05, .006, 57) for x in range(-1, 38, 6)] + [(16, .052, z, 44, .006, .05) for z in range(-24, 29, 6)])
    palette = [(.32, .055, .03), (.035, .13, .23), (.05, .17, .13), (.42, .19, .045), (.26, .27, .27), (.13, .05, .045), (.04, .055, .10)]; kits = [box_kit(s, f'箱{i}', c) for i, c in enumerate(palette)]; r = np.random.default_rng(4)
    for i in (67, 84):
        s.hide(I[i])
        for m in I[i]['mats']: o = s.place(kits[r.integers(7)], m[0, 3], m[1, 3], m[2, 3]); o.scale = (np.linalg.norm(m[:3, 0]) if i == 67 else 1, np.linalg.norm(m[:3, 2]) if i == 67 else 1, 1)
    auto.dress(s)
    for x, y, z in ((-.1, 12.6, -17.8), (19.2, 13.6, -17.8), (25.9, 10.6, 13.1)):
        for a, b in ((5, 6), (-5, 6), (0, -5), (6, -2)): s.spot((x, y, z), (x + a, 0, z + b), 900, '#ffc684', 84, .8, .2)
    for x in (-3, 6, 15, 23): s.spot((x, 10.1, -4), (x, 0, -1), 420, '#ffe0b4', 88, .8, .2)
    for z in (-14, -4, 6): s.spot((-5.4, 9, z), (-11.2, 2, z), 300, '#ffd9a8', 70)
    s.spot((-11.2, 8, -9), (-11.2, 2, -4), 180, '#ffe6c8', 80); s.area((10, 60, 20), (4, 0, -6), 60, 3600, '#7f9cc4')
    s.city(centre=(0, 0, -40), near=165, far=1200, count=540, ground=-1.5, tall=140, power=1.6, gap=lambda x, z: z > -160, fine=1.0, floor=False, haze=.7, lamps=.6)
