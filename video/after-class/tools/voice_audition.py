# -*- coding: utf-8 -*-
"""《下课以后》角色试音：用本机 Qwen3-TTS 复刻模型，从公开授权录音样本（AISHELL-3，Apache-2.0）出发，
给每个角色的候选声音合成第 1 集的真实台词（中英各几句），输出试音文件和清单，供作者挑选音色。

用法（Apple Silicon，装有 mlx-audio 的虚拟环境，在仓库根目录运行）：
    HF_HUB_OFFLINE=1 ~/venvs/xiaochen-tts/bin/python video/after-class/tools/voice_audition.py [--role zap]
输入：video/after-class/assets/voice-src/aishell3/ref/<说话人>.wav 与同名 .txt（参考录音与原文）
输出：video/after-class/assets/audition/<角色>-<说话人>-<语言><序号>.wav 与 manifest.json
"""
import argparse
import json
import os
import subprocess
import time

from voicelib import TRIM, plausible, similar  # 与正片配音共用打分规则

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
REF = os.path.join(ROOT, 'assets/voice-src/aishell3/ref')
OUT = os.path.join(ROOT, 'assets/audition')
MODEL = os.path.expanduser(os.environ.get('WPE_TTS_MODEL', '~/models/Qwen3-TTS-12Hz-1.7B-Base-4bit'))
GEN = dict(temperature=0.7, top_k=50, top_p=1.0, repetition_penalty=1.5, max_tokens=512)  # 与晓辰复刻参数一致

# 角色 → 候选说话人（AISHELL-3 编号，年龄段 A<14 B14–25 C26–40 D>41）
CANDIDATES = {
    'bot402': ['SSB0393', 'SSB0043', 'SSB0623'],   # 童声女、青年女、青年男
    'vendo': ['SSB0407', 'SSB0261', 'SSB0354'],    # 中年男、中年男、中老年女
    'uncleb': ['SSB0434', 'SSB0710'],              # 41 岁以上男、中年男
    'zap': ['SSB0394', 'SSB0316', 'SSB0544'],      # 青年男 ×3
    'moonie': ['SSB0018', 'SSB0193'],              # 青年女 ×2
    'phish': ['SSB0407', 'SSB0710', 'SSB0316'],    # 中年男、中年男、青年男（第 2 集起）
}

# 第 1 集里各角色的真实台词
LINES = {
    'bot402': {'zh': ['到！'], 'en': ['Here!']},  # 三连喊由 DERIVE 后期生成
    'vendo': {'zh': ['不是叫你。', '找零，零点零零二美元。规定里没写找零。', '嗯……到？'],
              'en': ['Not you.', "Change: zero point zero zero two dollars. Rules don't say give change.", 'Here?']},
    'uncleb': {'zh': ['孩子别哭，你这名字有来头。', '早年间，网站不会说话，只会报号。', '那当然！……听人说的。'],
               'en': ["Don't cry, kid. That name's got history.", "Back in the day, websites couldn't talk. They just yelled numbers.", 'Course I was! …I heard about it.']},
    'zap': {'zh': ['叮！盖章，算数！'], 'en': ['Ding! No backsies!']},
    'moonie': {'zh': ['改名啦！叫我四零四！'], 'en': ['New name, who dis? Four-oh-four!']},
    # 钓鱼佬：第 2 集草案台词
    'phish': {'zh': ['恭喜！你抽中免费披萨一年！点一下同意就送！', '不急。你刚才那一下，一直有效。'],
              'en': ['Congrats! You won free pizza for a year! Just tap Agree!', "No rush. That tap doesn't expire."]},
}

# 后期：小 402 升调加一点电子颗粒感；窜天猴升调显得尖细亢奋；其余保持原声
POST = {
    'bot402': 'asetrate=48000*1.22,aresample=48000,atempo=0.82,acrusher=bits=10:mode=log:aa=1',
    'moonie': 'asetrate=48000*1.15,aresample=48000,atempo=0.87',
}
# 小 402 的三连喊：同一句基础录音逐次升调、加音量，第三次放慢拖长（破音感由后期再加）
DERIVE = {'bot402': [('x2', 'asetrate=48000*1.06,aresample=48000,atempo=0.94,volume=1.5'),
                     ('x3', 'asetrate=48000*1.12,aresample=48000,atempo=0.62,volume=2.0')]}
# 单字台词模型不稳定：先带前缀合成（如“一二三，到！”），再按词级时间戳剪出最后那个字
CARRIER = {('bot402', 'zh'): '一二三，'}
SEEDS = [42, 7, 13, 21, 99, 123, 256, 777]




def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--role', default='', help='只做某个角色')
    a = ap.parse_args()
    import mlx.core as mx  # 延迟导入：只在真正合成时加载
    import numpy as np
    import soundfile as sf
    from mlx_audio.tts.utils import load_model

    os.makedirs(OUT, exist_ok=True)
    man_path = os.path.join(OUT, 'manifest.json')
    manifest = json.load(open(man_path, encoding='utf-8')) if os.path.exists(man_path) else []
    t0 = time.time()
    model = load_model(MODEL)
    from faster_whisper import WhisperModel  # 回听选优用
    from scipy.signal import resample_poly
    asr = WhisperModel('medium', device='cpu', compute_type='int8')
    print(f'模型加载 {time.time() - t0:.1f}s', flush=True)
    for role, spks in CANDIDATES.items():
        if a.role and role != a.role:
            continue
        manifest = [m for m in manifest if m['role'] != role]
        for spk in spks:
            ref_audio = os.path.join(REF, spk + '.wav')
            ref_text = open(os.path.join(REF, spk + '.txt'), encoding='utf-8').read().strip()
            for lang, lines in LINES[role].items():
                for i, text in enumerate(lines, 1):
                    t = time.time()
                    name = f'{role}-{spk}-{lang}{i}.wav'
                    dst = os.path.join(OUT, name)
                    best = None  # (得分, 种子, 识别结果)
                    gen_text = CARRIER.get((role, lang), '') + text
                    for seed in SEEDS:
                        mx.random.seed(seed)
                        parts = [np.asarray(r.audio, dtype=np.float32) for r in model.generate(
                            text=gen_text, ref_audio=ref_audio, ref_text=ref_text,
                            lang_code='chinese' if lang == 'zh' else 'english', split_pattern='\n', **GEN)]
                        raw = dst + '.raw.wav'
                        sf.write(raw, np.concatenate(parts), model.sample_rate)
                        cand = dst + f'.s{seed}.wav'
                        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', raw, '-filter:a', TRIM,
                                        '-ar', '48000', '-ac', '1', cand], check=True)
                        os.remove(raw)
                        dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', cand]))
                        au, sr = sf.read(cand, dtype='float32')
                        segs, _ = asr.transcribe(resample_poly(au, 16000, sr).astype(np.float32), language=lang, beam_size=1)
                        got = ''.join(x.text for x in segs).strip()
                        # 单字句识别常为空，只看时长；其余看时长 + 识别相似度
                        score = (1.0 if plausible(gen_text, lang, dur) else 0.0) + (similar(gen_text, got) if len(gen_text) > 3 else 0.5)
                        if best is None or score > best[0]:
                            if best:
                                os.remove(best[3])
                            best = (score, seed, got, cand)
                        else:
                            os.remove(cand)
                        if score >= 1.85:
                            break
                    if (role, lang) in CARRIER:  # 剪出最后一个字
                        au, sr = sf.read(best[3], dtype='float32')
                        segs, _ = asr.transcribe(resample_poly(au, 16000, sr).astype(np.float32), language=lang, beam_size=1, word_timestamps=True)
                        words = [w for x in segs for w in (x.words or [])]
                        start = max(0.0, words[-1].start - 0.08) if words else 0.0
                        sf.write(best[3], au[int(start * sr):], sr)
                    flt = ','.join(x for x in [POST.get(role, '')] if x) or 'anull'
                    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', best[3], '-filter:a', flt, '-ar', '48000', '-ac', '1', dst], check=True)
                    manifest.append({'role': role, 'spk': spk, 'lang': lang, 'n': i, 'text': text, 'file': name,
                                     'seed': best[1], 'score': round(best[0], 2), 'asr': best[2]})
                    for tag, extra in DERIVE.get(role, []):
                        dname = f'{role}-{spk}-{lang}{i}{tag}.wav'
                        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', dst, '-filter:a', extra, '-ar', '48000', '-ac', '1',
                                        os.path.join(OUT, dname)], check=True)
                        manifest.append({'role': role, 'spk': spk, 'lang': lang, 'n': i, 'text': text + ('！' if lang == 'zh' else '!') * (2 if tag == 'x2' else 4),
                                         'file': dname, 'derived': True})
                    os.remove(best[3])
                    json.dump(manifest, open(man_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
                    print(f'{name}  用时 {time.time() - t:4.1f}s  种子 {best[1]} 得分 {best[0]:.2f}  {text} → {best[2]}', flush=True)
    print('完成', flush=True)


if __name__ == '__main__':
    main()
