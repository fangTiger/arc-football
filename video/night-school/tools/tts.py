# -*- coding: utf-8 -*-
"""Arc 夜校旁白合成：读取 <EP>/script.json，用本地晓辰复刻音色（Qwen3-TTS / MLX）逐句说英文，
输出 out/<EP>/audio/NN.wav 与 manifest.json。小 402 的气泡行（bot）不配音，只记录固定时长。

用法（Apple Silicon，装有 mlx-audio 的虚拟环境）：
    EP=ep01-arc-basics HF_HUB_OFFLINE=1 ~/venvs/xiaochen-tts/bin/python tools/tts.py [--only 3,7] [--seed 7]
环境变量：WPE_TTS_DIR（音色目录）、WPE_TTS_MODEL（模型目录）
"""
import argparse
import json
import os
import subprocess
import time

from paths import OUT, first_existing, load_lines

TTS_DIR = first_existing('WPE_TTS_DIR', '~/Downloads/晓辰本地复刻', '/Users/captain/python/Claude/life-guiji/tts')
MODEL = first_existing('WPE_TTS_MODEL', '~/models/Qwen3-TTS-12Hz-1.7B-Base-4bit')
AUDIO = os.path.join(OUT, 'audio')
SPEED = 1.2  # 作者要求语速比默认 1.1 稍快，保留音高


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='', help='只重做指定序号，逗号分隔')
    ap.add_argument('--seed', type=int, default=None, help='覆盖随机种子（重做不满意的句子时用）')
    a = ap.parse_args()
    only = {int(x) for x in a.only.split(',') if x}
    _, lines = load_lines()
    os.makedirs(AUDIO, exist_ok=True)
    man_path = os.path.join(AUDIO, 'manifest.json')
    manifest = json.load(open(man_path, encoding='utf-8')) if os.path.exists(man_path) else {}
    model = None
    for i, (sid, l) in enumerate(lines):
        key = f'{i:02d}'
        if l.get('bot'):  # 小 402 不配音
            manifest[key] = {'scene': sid, 'text': l['text'], 'say': '', 'bot': l['bot'], 'dur': l.get('dur', 2.2)}
            continue
        if only and i not in only:
            continue
        say = l.get('say', l['text'])
        wav = os.path.join(AUDIO, key + '.wav')
        if not only and key in manifest and manifest[key].get('say') == say and os.path.exists(wav):
            continue  # 文本未变则跳过
        if model is None:
            import mlx.core as mx  # 延迟导入：只有真要合成时才加载模型
            import numpy as np
            import soundfile as sf
            from mlx_audio.tts.utils import load_model
            cfg = json.load(open(os.path.join(TTS_DIR, '复刻参数.json'), encoding='utf-8'))
            g = cfg['generation']
            ref_text = open(os.path.join(TTS_DIR, '参考台词.txt'), encoding='utf-8').read().strip()
            ref_audio = os.path.join(TTS_DIR, '晓辰参考干声.wav')
            t0 = time.time()
            model = load_model(MODEL)
            print(f'模型加载 {time.time() - t0:.1f}s', flush=True)
        mx.random.seed(a.seed if a.seed is not None else g['seed'])
        t = time.time()
        parts = [np.asarray(r.audio, dtype=np.float32) for r in model.generate(
            text=say, ref_audio=ref_audio, ref_text=ref_text, lang_code='english',
            temperature=g['temperature'], top_k=g['top_k'], top_p=g['top_p'],
            repetition_penalty=g['repetition_penalty'], max_tokens=g['max_tokens'], split_pattern='\n')]
        raw = wav + '.raw.wav'
        sf.write(raw, np.concatenate(parts), model.sample_rate)
        # 变速并切掉首尾静音，句间停顿由时间轴统一控制
        flt = f'atempo={SPEED},silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', raw, '-filter:a', flt, '-ar', '48000', '-ac', '1', wav], check=True)
        os.remove(raw)
        dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav]))
        manifest[key] = {'scene': sid, 'text': l['text'], 'say': say, 'dur': round(dur, 3)}
        json.dump(manifest, open(man_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print(f'{key} {dur:5.2f}s 用时 {time.time() - t:4.1f}s  {say}', flush=True)
    json.dump(manifest, open(man_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('完成', flush=True)


if __name__ == '__main__':
    main()
