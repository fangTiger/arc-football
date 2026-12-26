"""议事会：石柱环绕的圆形议事厅。"""
import math
import auto

LOOK = {'power': 5, 'key': 0.07}


def build(s):
    I = s.items(); wood = s.mat('胡桃木', '#5a3826', tex='american_walnut_veneer', scale=1.5, tint=.35, rough_mul=.7, coat=.2); brass = s.mat('黄铜', '#b8864a', .24, 1); stone = s.mat('米色大理石', '#a8977f', tex='marble_01', scale=3.2, tint=.55, rough_mul=.7); dark = s.mat('深色石', '#2b2927', tex='marble_01', scale=3, tint=.8, rough_mul=.5); wall = s.mat('墙漆', '#54443a', tex='painted_plaster_wall', scale=2.8, tint=.95); warm = s.glow('暖灯带', '#ffcb90', 10); leather = s.mat('皮面', '#3b2a26', tex='fabric_leather_01', scale=.7, tint=.8)
    s.look['paint'] = {'524641': wood, '936f48': brass, '362f2f': dark, '52382e': wood, '715143': wood, 'b7915d': brass, '3d3336': leather, '29282a': dark, '29282b': dark, '36343a': dark, 'c19252': s.mat('铜环', '#c19252', .2, 1), '755b42': s.mat('铜环2', '#a07a4c', .24, 1)}
    s.hide(I[1], I[3]); floor = s.tiles('地面', 'marble_01', (1.8, 1.8), '#7d7264', .7, .12, 5, second='#4a423a'); inner = s.mat('内场石', '#4a3f38', tex='marble_01', scale=3.6, tint=.6, rough_mul=.35)
    s.lathe(s.mat('外环石', '#6a5c4e', tex='marble_01', scale=3.6, tint=.6, rough_mul=.5), [(10.6, 0), (14.0, 0), (14.0, .006)], (0, .0, 0), 160); s.lathe(inner, [(.01, 0), (10.58, 0), (10.58, .008)], (0, .3, 0), 160)
    s.box(floor, 0, -.72, 0, 90, .2, 90, bevel=0); R = 24.5
    s.lathe(stone, [(14.1, -.62), (15.0, -.62), (15.0, -.42), (14.1, -.42)], steps=160); s.lathe(warm, [(14.15, -.40), (14.2, -.40), (14.2, -.37)], steps=160)
    # 圆厅的墙、柱与檐口
    # 镜头在厅外高处，正面一侧留空
    arc = [(R * math.sin(math.radians(a)), 0, -R * math.cos(math.radians(a))) for a in range(-112, 113, 3)]
    ring = lambda mat, prof: s.sweep(mat, arc, [(R - r, h) for r, h in prof])
    ring(wall, [(R + 2.2, -1), (R + 2.2, 26), (R + 2.6, 26), (R + 2.6, -1)][::-1]); ring(wood, [(R + 2.1, -.7), (R + 2.1, 3.4), (R + 2.2, 3.5)]); ring(brass, [(R + 2.0, 3.5), (R + 1.95, 3.6), (R + 2.2, 3.7)]); ring(stone, [(R - 1, 13.4), (R - 1.1, 13.7), (R - 1.0, 14.4), (R - 1.3, 14.6), (R - 1.3, 14.9), (R + 2.2, 14.9), (R + 2.2, 13.4)]); ring(warm, [(R - .7, 13.3), (R - .6, 13.3), (R - .6, 13.36)])
    def column(): s.box(stone, 0, -.45, 0, 1.7, .4, 1.7); s.lathe(brass, [(.75, -.25), (.78, -.15), (.68, 0)], steps=40); s.lathe(stone, [(.64, 0), (.64, 4), (.56, 12.4)], steps=48); s.lathe(brass, [(.56, 12.4), (.62, 12.5), (.6, 12.6), (.8, 12.95)], steps=40); s.box(stone, 0, 13.2, 0, 1.8, .5, 1.8)
    kit = s.group(column)
    for k in range(24):
        if 7 < k < 16: continue
        a = math.radians(k * 15 + 7.5); x, z = R * math.sin(a), -R * math.cos(a); s.place(kit, x, 0, z, -a)
        if z < 8: q = math.radians(k * 15); u, v = math.sin(q), -math.cos(q); s.spot((u * (R + .9), .2, v * (R + .9)), (u * (R + 2.1), 9, v * (R + 2.1)), 170, '#ffd4a0', 70); s.spot((x * .93, .3, z * .93), (x, 9, z), 90, '#ffdcb0', 40)
    s.pane(I[200])
    auto.dress(s)
    for k in range(10): a = k * math.pi / 5; s.spot((6 * math.sin(a), 21, 6 * math.cos(a)), (8 * math.sin(a), 0, 8 * math.cos(a)), 900, '#ffe8d0', 46, .8, .2)
    s.spot((0, 22, 5), (0, 2, 0), 1600, '#ffe8c8', 24); s.area((0, 25, 0), (0, 0, 0), 26, 420, '#ffe8d2'); s.city()
