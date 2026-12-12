# -*- coding: utf-8 -*-
"""《下课以后》音效：全部用代码合成（numpy），不依赖外部音效素材。make(kind, dur) 返回 48k 单声道 float32"""
import numpy as np
from scipy.signal import butter, sosfilt

SR = 48000
rng = np.random.default_rng(7)


def t_(d): return np.arange(int(d * SR)) / SR


def env(d, a=.005, decay=8.0):
    t = t_(d)
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t * decay)


def sine(f, d):
    """f 可以是常数或逐样本频率数组"""
    f = np.broadcast_to(np.asarray(f, dtype=float), (int(d * SR),))
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def square(f, d): return np.sign(sine(f, d)) * .6


def noise(d): return rng.standard_normal(int(d * SR))


def band(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], btype='band', fs=SR, output='sos'), x)


def low(x, f, order=2):
    return sosfilt(butter(order, f, btype='low', fs=SR, output='sos'), x)


def cat(*xs): return np.concatenate(xs)


def gap(d): return np.zeros(int(d * SR))


def bell(freqs, d, decay=5.0, vol=.25):
    return sum(sine(f, d) * env(d, .002, decay * (1 + k * .5)) for k, f in enumerate(freqs)) / len(freqs) * vol


def place(dst, x, at):
    i = int(at * SR)
    if i >= len(dst):
        return
    n = min(len(x), len(dst) - i)
    dst[i:i + n] += x[:n]


def make(kind, dur=None):
    if kind == 'hah':        # 哈气
        d = .7; e = np.minimum(1, t_(d) / .12) * np.exp(-t_(d) * 3)
        return band(noise(d), 500, 3500) * e * .18
    if kind == 'squeak':     # 擦玻璃“吱吱”
        out = gap(.95)
        for k in range(4):
            d = .17; f = np.linspace(1800, 2700, int(d * SR)) + 120 * np.sin(t_(d) * 80)
            place(out, sine(f, d) * env(d, .01, 9) * .09, k * .22)
        return out
    if kind == 'sparkle':    # 高光“叮”
        out = gap(.8)
        for k, f in enumerate([2093, 2637, 3136, 4186]):
            place(out, bell([f], .5, 7, .16), k * .06)
        return out
    if kind == 'click':      # 按钮“咔”
        d = .05
        return (band(noise(d), 1500, 6000) * env(d, .001, 120) * .5 + sine(2200, d) * env(d, .001, 90) * .2)
    if kind == 'beep':       # 提示“嘟”
        d = .2; return square(880, d) * np.minimum(1, t_(d) / .005) * np.exp(-t_(d) * 4) * .12
    if kind == 'pop':        # 敬礼“啪”
        d = .08; return low(noise(d), 2500) * env(d, .001, 60) * .5
    if kind == 'chalk':      # 粉笔沙沙
        out = gap(1.1)
        for k in range(7):
            d = .1 + rng.random() * .06
            place(out, band(noise(d), 2500, 7000) * env(d, .01, 14) * .2, k * .15)
        return out
    if kind == 'thud':       # 盖章“咚”
        d = .5; f = np.linspace(110, 55, int(d * SR))
        return sine(f, d) * env(d, .002, 9) * .55 + low(noise(d), 900) * env(d, .001, 40) * .25
    if kind == 'stamp':      # 盖章“啪”（更脆）
        return make('thud') * .8 + cat(low(noise(.06), 4000) * env(.06, .001, 70) * .5, gap(.44))
    if kind == 'growl':      # 8-bit“咕噜”小调
        notes = [392, 349, 311, 262, 233, 196]
        return cat(*[square(np.linspace(f, f * .94, int(.13 * SR)), .13) * env(.13, .005, 4) * .09 for f in notes])
    if kind == 'sip':        # 喝茶“嘶溜”
        d = .55; f = np.linspace(.5, 1, int(d * SR))
        return band(noise(d), 1500, 6000) * np.sin(np.pi * t_(d) / d) * f * .12
    if kind == 'register':   # 收银机“叮”
        return cat(low(noise(.04), 5000) * env(.04, .001, 50) * .3, bell([2637, 3951], .9, 4, .3))
    if kind == 'error':      # 电脑报错“噔”
        return cat(bell([523, 1046], .22, 7, .3), bell([392, 784], .5, 5, .3))
    if kind == 'crash':      # 死机长音“哔——”下滑
        d = 1.1; f = 1400 - 700 * t_(d) / d
        return sine(f, d) * np.minimum(1, t_(d) / .01) * np.exp(-t_(d) * 1.6) * .14
    if kind == 'fan':        # 扇风“噗噗”
        out = gap(1.6)
        for k in range(5):
            place(out, low(noise(.18), 700) * np.sin(np.pi * t_(.18) / .18) * .35, k * .3)
        return out
    if kind == 'crackle':    # 篝火“噼啪”
        out = low(noise(3.2), 600) * .03
        for _ in range(26):
            place(out, band(noise(.02), 1500, 7000) * env(.02, .0005, 200) * (.2 + rng.random() * .3), rng.random() * 3.1)
        return out * np.minimum(1, t_(3.2) / .3) * np.minimum(1, (3.2 - t_(3.2)) / .5)
    if kind == 'rustle':     # 卷轴“哗啦啦”
        d = 2.2; am = .55 + .45 * np.sin(t_(d) * 2 * np.pi * 9) ** 2
        return band(noise(d), 1200, 6000) * am * np.minimum(1, t_(d) / .05) * np.exp(-t_(d) * .9) * .2
    if kind == 'clang':      # 垃圾桶“哐当”
        d = 1.2
        return (bell([523, 1310, 2240, 3510], d, 3.5, .45) + low(noise(d), 3000) * env(d, .001, 25) * .4)
    if kind == 'cricket':    # 蟋蟀
        out = gap(1.2)
        for k in range(3):
            for j in range(4):
                place(out, sine(4500, .025) * env(.025, .002, 60) * .1, k * .35 + j * .04)
        return out
    if kind == 'dingdong':   # 叫号“叮咚”
        return cat(bell([659, 1318], .45, 4, .3)[:int(.35 * SR)], bell([523, 1046], 1.0, 3, .3))
    if kind == 'flip':       # 日历越翻越快
        d = 4.6; out = gap(d); tt = 0.0
        while tt < d - .05:
            place(out, band(noise(.03), 2000, 7000) * env(.03, .001, 90) * .25, tt)
            tt += max(.035, .35 * (1 - tt / d) ** 2)
        return out
    if kind == 'coin':       # 投币“叮”
        return cat(bell([1976, 3951], .12, 20, .25)[:int(.07 * SR)], bell([2637, 5274], .6, 6, .28))
    if kind == 'coin2':      # 吐币“叮当”
        out = gap(1.2)
        place(out, make('coin'), 0)
        for k, a in enumerate([.35, .55, .68, .76]):
            place(out, bell([2900 - k * 120], .2, 18, .14 / (k + 1)), a)
        return out
    if kind == 'choir':      # 天使合唱“啊——”
        d = dur or 2.0; t = t_(d); v = 1 + .006 * np.sin(t * 2 * np.pi * 5.5)
        x = sum(sum(np.sin(2 * np.pi * f * h * v * t) / h ** 1.2 for h in range(1, 7)) for f in [220, 277, 330, 440, 554])
        x = band(x, 300, 3500) / 18
        return x * np.minimum(1, t / .35) * .22
    if kind == 'scratch':    # 唱片划针“吱”
        d = .32; f = 1600 * np.exp(-t_(d) * 6) + 200
        return (band(noise(d), 800, 5000) * .35 + sine(f, d) * .2) * env(d, .002, 6) * .6
    if kind == 'gulp':       # 咽回去
        d = .22; f = np.linspace(260, 110, int(d * SR)); return sine(f, d) * np.sin(np.pi * t_(d) / d) * .3
    if kind == 'whoosh':     # 风声“嗖”
        d = .55; x = noise(d); sw = band(x, 400, 2500) * .6 + band(x, 2500, 7000) * np.linspace(0, 1, len(x))
        return sw * np.sin(np.pi * t_(d) / d) ** 2 * .3
    if kind == 'ding':       # 闪电“叮！”
        return bell([1568, 3136, 4699], .9, 5, .32)
    if kind == 'dingroll':   # 越来越快的“叮叮叮”
        d = dur or 6.6; out = gap(d + 1); tt = 0.0
        while tt < d:
            place(out, bell([1568 + (tt / d) * 600, 3136], .25, 14, .16), tt)
            tt += max(.07, .55 * (1 - tt / d) ** 1.6)
        return out
    if kind == 'printer':    # 打印小票“滋滋滋”
        d = 1.8; am = (np.sin(t_(d) * 2 * np.pi * 14) > 0) * .8 + .2
        return (square(120, d) * .05 + band(noise(d), 2000, 6000) * .06) * am * np.minimum(1, (d - t_(d)) / .05)
    if kind == 'whistle':    # 西部片口哨
        out = gap(2.6); tt = 0
        for f, d in [(880, .35), (1175, .55), (1047, .25), (880, .3), (659, .9)]:
            v = 1 + .012 * np.sin(t_(d) * 2 * np.pi * 6)
            place(out, sine(f * v, d) * np.minimum(1, t_(d) / .04) * np.minimum(1, (d - t_(d)) / .06) * .14, tt); tt += d
        return out
    if kind == 'wind':       # 风声
        d = 3.0; am = .5 + .5 * np.sin(t_(d) * 2 * np.pi * .4) ** 2
        return low(noise(d), 900) * am * np.minimum(1, t_(d) / .6) * np.minimum(1, (d - t_(d)) / .8) * .16
    if kind == 'lonebeep':   # 孤零零的“哔”
        d = .28; return sine(1000, d) * np.minimum(1, t_(d) / .01) * np.minimum(1, (d - t_(d)) / .03) * .08
    if kind == 'fizz':       # 短路“滋啦”
        d = 1.2; x = band(noise(d), 1500, 8000) * (rng.random(int(d * SR)) > .6) + square(100, d) * .2
        return x * np.minimum(1, t_(d) / .01) * np.exp(-t_(d) * 1.8) * .22
    if kind == 'rise':       # 小火箭尖叫哨笛
        d = .9; f = np.linspace(600, 2600, int(d * SR)); return sine(f, d) * np.minimum(1, t_(d) / .05) * np.minimum(1, (d - t_(d)) / .05) * .1
    if kind == 'boom':       # 爆竹“轰”
        d = 1.6; f = np.linspace(80, 35, int(d * SR))
        return (low(noise(d), 1200) * .7 + sine(f, d) * .6) * env(d, .002, 3) * .7
    if kind == 'clack':      # 钥匙一拧“咔哒”（两下金属咬合）
        out = gap(.35)
        for at, f in [(0, 2600), (.11, 1900)]:
            place(out, band(noise(.08), f, f * 2.2) * env(.08, .001, 60) * .5 + bell([f * .9], .08, 40, .12), at)
        return out
    if kind == 'shatter':    # 钥匙碎掉“咔嚓”加碎片叮当
        d = 1.1; out = band(noise(d), 2500, 9000) * env(d, .001, 9) * .35
        for k in range(9):
            place(out, bell([3000 + rng.random() * 3000], .25, 18, .07), .08 + k * .07 + rng.random() * .04)
        return out
    if kind == 'reel':       # 鱼线卷轮“咔咔咔”
        d = dur or .6; out = gap(d); tt = 0.0
        while tt < d - .03:
            place(out, band(noise(.02), 2500, 6000) * env(.02, .001, 150) * .25, tt); tt += .035
        return out
    if kind == 'winder':     # 拧煮蛋计时器“咔、咔、咔”（比卷轮慢、低沉）
        d = dur or .7; out = gap(d + .05); tt = 0.0
        while tt < d - .04:
            place(out, band(noise(.03), 1200, 3200) * env(.03, .001, 110) * .3 + bell([1800], .03, 90, .05), tt); tt += .09
        return out
    if kind == 'alarm':      # 煮蛋计时器“叮铃铃”：小锤快速敲铃
        d = dur or 1.3; out = gap(d + .4); tt = 0.0
        while tt < d:
            place(out, bell([2350, 3520, 4700], .12, 30, .11), tt); tt += 1 / 17
        return out * np.concatenate([np.ones(int(d * SR)), np.linspace(1, 0, len(out) - int(d * SR))])
    if kind == 'whir':       # 钟楼指针飞转：滴答越来越快再慢下来
        d = dur or 3.2; out = gap(d + .1); tt = 0.0
        while tt < d:
            k = tt / d; place(out, band(noise(.015), 3000, 7000) * env(.015, .001, 200) * .18, tt)
            tt += .02 + .16 * (2 * k - 1) ** 2
        return out
    raise ValueError('未知音效 ' + kind)
