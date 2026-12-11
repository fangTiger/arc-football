# -*- coding: utf-8 -*-
"""《下课以后》正片配音：读 <EP>/script.json，按角色音色逐句合成某一语言的全部台词。
输出 out/<EP>/<lang>/audio/<镜头>-<序号>.wav 与 manifest.json（含时长、种子、回听得分与识别结果）。
同一角色同一朗读文本只合成一次（base/ 缓存），fx 变体（三连喊、咽回去、捂嘴）从基础录音派生。

用法（仓库根目录）：
    VLANG=zh EP=ep01-here HF_HUB_OFFLINE=1 ~/venvs/xiaochen-tts/bin/python video/after-class/tools/tts.py [--redo s05-1,s21-0] [--seeds 7,13]
"""
import argparse
import hashlib
import json
import os
import re
import time

import voicelib as V

EP = os.environ.get('EP', 'ep01-here')
LANG = os.environ.get('VLANG', 'zh')
OUT = os.path.join(V.ROOT, 'out', EP, LANG, 'audio')
FLAG = 1.5  # 低于此分在日志里标“需复查”


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--redo', default='', help='强制重做的句子键，逗号分隔')
    ap.add_argument('--seeds', default='', help='重做时改用的种子，逗号分隔')
    a = ap.parse_args()
    redo = {x for x in a.redo.split(',') if x}
    seeds = [int(x) for x in a.seeds.split(',') if x] or V.SEEDS
    voices = V.load_voices()
    script = json.load(open(os.path.join(V.ROOT, EP, 'script.json'), encoding='utf-8'))
    os.makedirs(os.path.join(OUT, 'base'), exist_ok=True)
    man_path = os.path.join(OUT, 'manifest.json')
    man = json.load(open(man_path, encoding='utf-8')) if os.path.exists(man_path) else {}
    synth = None
    say_key = 'sayZh' if LANG == 'zh' else 'sayEn'
    for s in script['shots']:
        for k, l in enumerate(s['lines']):
            if l.get('bubble'):
                continue
            key = f"{s['id']}-{k}"
            v = voices[l['who']]
            say = l.get(say_key, l[LANG])
            # 前缀只给单字台词用（如“到！”“付！”），多字句直接合成
            carrier = v.get('carrier', {}).get(LANG, '') if len(re.sub(r'[\W_]', '', say)) <= 1 else ''
            h = hashlib.sha1(f"{l['who']}|{LANG}|{carrier}{say}".encode()).hexdigest()[:10]
            base = os.path.join(OUT, 'base', f"{l['who']}-{h}.wav")
            wav = os.path.join(OUT, key + '.wav')
            sig = {'who': l['who'], 'say': say, 'fx': l.get('fx', ''), 'post': v['post'], 'fxf': voices['fx'].get(l.get('fx', ''), '')}
            if key not in redo and os.path.exists(wav) and all(man.get(key, {}).get(x) == y for x, y in sig.items()):
                continue
            bases = man.setdefault('_base', {})
            info = bases.get(os.path.basename(base), {})
            if key in redo or not os.path.exists(base):
                if synth is None:
                    t0 = time.time()
                    synth = V.Synth()
                    print(f'模型加载 {time.time() - t0:.1f}s', flush=True)
                t = time.time()
                info = synth.line(say, v['ref'], LANG, base, carrier=carrier, seeds=seeds if key in redo else V.SEEDS)
                info['took'] = round(time.time() - t, 1)
                bases[os.path.basename(base)] = info
            flt = v['post'] + (',' + voices['fx'][l['fx']] if l.get('fx') else '')
            V.ffmpeg(base, flt, wav)
            man[key] = {**{x: info.get(x) for x in ('seed', 'score', 'asr')}, **sig, 'text': l[LANG], 'dur': round(V.duration(wav), 3)}
            json.dump(man, open(man_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
            m = man[key]
            warn = '  ← 需复查' if (m['score'] or 0) < FLAG else ''
            print(f"{key} {l['who']:7s} {m['dur']:5.2f}s 种子 {m['seed']} 得分 {m['score']}  {say} → {m['asr']}{warn}", flush=True)
    json.dump(man, open(man_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('完成', LANG, flush=True)


if __name__ == '__main__':
    main()
