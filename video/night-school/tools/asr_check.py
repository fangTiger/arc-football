# -*- coding: utf-8 -*-
"""回听核对：用 faster-whisper（英文）把每句配音转回文字，和朗读稿比对，找出读错、漏读的句子
用法：EP=ep01-arc-basics HF_HUB_OFFLINE=1 ~/venvs/xiaochen-tts/bin/python tools/asr_check.py [--only 3,7]"""
import argparse, difflib, json, os, re
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from faster_whisper import WhisperModel
from paths import OUT

ap = argparse.ArgumentParser(); ap.add_argument('--only', default=''); a = ap.parse_args()
only = {f'{int(x):02d}' for x in a.only.split(',') if x}
man = json.load(open(os.path.join(OUT, 'audio/manifest.json'), encoding='utf-8'))
m = WhisperModel('medium', device='cpu', compute_type='int8')
# 数字、缩写统一成读法再比对，避免“twenty”与“20”之类的假差异
WORDS = {'0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine'}
def norm(s):
    s = s.lower().replace('usdc', 'u s d c').replace('evm', 'e v m').replace('eth ', 'e t h ')
    s = re.sub(r'\d', lambda x: ' ' + WORDS[x.group()] + ' ', s)
    return re.sub(r'[^a-z]', '', s)
rows = []
for k in sorted(man):
    if man[k].get('bot') or (only and k not in only):
        continue
    au, sr = sf.read(os.path.join(OUT, f'audio/{k}.wav'), dtype='float32')
    au = resample_poly(au, 16000, sr).astype(np.float32)   # 直接传数组，绕开 av 解码库的版本问题
    got = ''.join(s.text for s in m.transcribe(au, language='en')[0])
    r = difflib.SequenceMatcher(None, norm(man[k]['say']), norm(got)).ratio()
    rows.append((r, k, man[k]['say'], got))
    print(f'{k} {r:.2f} | {got.strip()}', flush=True)
json.dump(rows, open(os.path.join(OUT, 'asr.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('最低相似度：')
for r, k, s, g in sorted(rows)[:8]:
    print(f'{k} {r:.2f}\n  稿：{s}\n  听：{g.strip()}')
