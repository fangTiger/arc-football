# -*- coding: utf-8 -*-
"""混音：按时间轴把逐句配音放上音轨，合成小 402 的“哔哔”、死机长音和下课铃，
叠加 BGM（压低、配音时侧链再压、首尾淡入淡出），整体响度归一到 -16 LUFS。
输出 out/<EP>/narration.wav 与 out/<EP>/mix.wav
用法：EP=ep01-arc-basics ~/venvs/xiaochen-tts/bin/python tools/mix.py"""
import json, os, subprocess
import numpy as np, soundfile as sf
from paths import HERE, OUT, ASSETS
SR = 48000
tl = json.load(open(os.path.join(OUT, 'timeline.json'), encoding='utf-8'))
n = int((tl['duration'] + .5) * SR)
voice = np.zeros(n, dtype=np.float32)
for l in tl['lines']:
    if l.get('bot'):
        continue
    a, sr = sf.read(os.path.join(HERE, l['wav']), dtype='float32')
    assert sr == SR, sr
    if a.ndim > 1: a = a.mean(axis=1)
    i = int(l['start'] * SR); voice[i:i + len(a)] += a[:max(0, n - i)]


def tone(freqs, dur, vol=.25, decay=8.0, attack=.005):
    """合成短音：多个频率叠加 + 指数衰减包络"""
    t = np.arange(int(dur * SR)) / SR
    env = np.minimum(1, t / attack) * np.exp(-t * decay)
    return (sum(np.sin(2 * np.pi * f * t) for f in freqs) / len(freqs) * env * vol).astype(np.float32)


def sfx(kind):
    gap = np.zeros(int(.07 * SR), dtype=np.float32)
    if kind == 'beep':   # 小 402 说话：两声短促的“哔哔”
        return np.concatenate([tone([1320, 2640], .09, .16, 18), gap, tone([1760, 3520], .11, .16, 16)])
    if kind == 'crash':  # 死机：一声下滑的长“哔——”
        t = np.arange(int(1.1 * SR)) / SR
        f = 1400 - 700 * t / 1.1
        return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, t / .01) * np.exp(-t * 1.6) * .14).astype(np.float32)
    if kind == 'bell':   # 下课铃：两记钟声
        b = tone([880, 1760, 2637], 1.6, .22, 2.4)
        out = np.zeros(int(2.2 * SR), dtype=np.float32); out[:len(b)] += b; out[int(.45 * SR):int(.45 * SR) + len(b)] += b[:len(out) - int(.45 * SR)] * .8
        return out
    raise ValueError(kind)


fx = np.zeros(n, dtype=np.float32)
for e in tl['sfx']:
    a = sfx(e['kind']); i = int(max(0, e['at']) * SR); fx[i:i + len(a)] += a[:max(0, n - i)]
sf.write(os.path.join(OUT, 'narration.wav'), voice, SR)
sf.write(os.path.join(OUT, 'sfx.wav'), fx, SR)
dur = tl['duration']
flt = (f"[2:a]atrim=0:{dur},volume=0.14,afade=t=in:d=1.5,afade=t=out:st={dur - 3.5}:d=3.5[b];"
       f"[0:a]asplit=2[v][sc];[b][sc]sidechaincompress=threshold=0.03:ratio=4:attack=40:release=500[bd];"
       f"[v][1:a][bd]amix=inputs=3:duration=first:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[o]")
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', os.path.join(OUT, 'narration.wav'), '-i', os.path.join(OUT, 'sfx.wav'),
                '-i', os.path.join(ASSETS, 'bgm.mp3'), '-filter_complex', flt, '-map', '[o]', '-ar', '48000', '-ac', '2',
                os.path.join(OUT, 'mix.wav')], check=True)
print('混音完成', round(dur, 1), '秒')
