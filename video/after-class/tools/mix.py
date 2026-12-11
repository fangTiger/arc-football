# -*- coding: utf-8 -*-
"""《下课以后》混音：逐句配音按时间轴落位（每句先统一响度），叠加代码合成的音效，
BGM 压低、有人说话时侧链再压、mute 段压掉、首尾淡入淡出，整体响度归一到 -16 LUFS。
输出 out/<EP>/<lang>/mix.wav。用法：VLANG=zh EP=ep01-here ~/venvs/xiaochen-tts/bin/python video/after-class/tools/mix.py"""
import json
import os
import subprocess

import numpy as np
import soundfile as sf

import sfx as FX

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
EP = os.environ.get('EP', 'ep01-here')
LANG = os.environ.get('VLANG', 'zh')
OUT = os.path.join(ROOT, 'out', EP, LANG)
SR = FX.SR
VOICE_RMS = 0.075  # 每句台词统一到的 RMS（约 -22.5 dBFS）

tl = json.load(open(os.path.join(OUT, 'timeline.json'), encoding='utf-8'))
dur = tl['duration']
n = int((dur + .5) * SR)
voice = np.zeros(n, dtype=np.float32)
for l in tl['lines']:
    if l.get('bubble'):
        continue
    a, sr = sf.read(os.path.join(OUT, 'audio', l['wav']), dtype='float32')
    assert sr == SR, sr
    if a.ndim > 1:
        a = a.mean(axis=1)
    rms = float(np.sqrt(np.mean(a ** 2))) or 1
    a = a * min(4.0, VOICE_RMS / rms)
    if l.get('vo'):  # 画外音：略带一点空间感
        a = np.convolve(a, np.r_[1, np.zeros(int(.03 * SR)), .25], mode='full')[:len(a) + int(.03 * SR)]
    FX.place(voice, a, l['start'])

shot_end = {s['id']: s['end'] for s in tl['shots']}
fx = np.zeros(n, dtype=np.float32)
mutes = []
for i, e in enumerate(tl['sfx']):
    if e['kind'] == 'unmute':
        continue
    if e['kind'] == 'mute':  # dur 缺省：到同一镜头的下一个 unmute 为止，没有就到镜头结束
        if e.get('dur'):
            stop = e['at'] + e['dur']
        else:
            un = [x['at'] for x in tl['sfx'][i + 1:] if x['shot'] == e['shot'] and x['kind'] == 'unmute']
            stop = un[0] if un else shot_end[e['shot']]
        mutes.append((e['at'], stop))
        continue
    d = e.get('dur')
    if e['kind'] == 'choir' and not d:  # 合唱一直唱到同一镜头的下一个音效（划针）
        nxt = [x['at'] for x in tl['sfx'][i + 1:] if x['shot'] == e['shot']]
        d = (nxt[0] if nxt else shot_end[e['shot']]) - e['at']
    FX.place(fx, FX.make(e['kind'], d).astype(np.float32), max(0, e['at']))
sf.write(os.path.join(OUT, 'narration.wav'), voice, SR)
sf.write(os.path.join(OUT, 'sfx.wav'), fx, SR)
# BGM 音量包络：mute 段压到 0（前后 0.15 秒过渡）
vol = ' + '.join(f"between(t,{a:.3f},{b:.3f})" for a, b in mutes) or '0'
bgm = os.path.join(ROOT, 'assets', 'bgm.mp3')
flt = (f"[2:a]atrim=0:{dur},asetpts=N/SR/TB,volume=0.16,volume='if({vol},0.0,1)':eval=frame,afade=t=in:d=1.2,afade=t=out:st={dur - 3}:d=3[b];"
       f"[0:a]asplit=2[v][sc];[b][sc]sidechaincompress=threshold=0.02:ratio=5:attack=30:release=400[bd];"
       f"[v][1:a][bd]amix=inputs=3:duration=first:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[o]")
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', os.path.join(OUT, 'narration.wav'), '-i', os.path.join(OUT, 'sfx.wav'),
                '-i', bgm, '-filter_complex', flt, '-map', '[o]', '-ar', '48000', '-ac', '2', os.path.join(OUT, 'mix.wav')], check=True)
print('混音完成', LANG, round(dur, 1), '秒，音效', sum(x['kind'] not in ('mute', 'unmute') for x in tl['sfx']), '个，静音段', len(mutes))
