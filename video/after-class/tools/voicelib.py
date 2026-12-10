# -*- coding: utf-8 -*-
"""《下课以后》配音公共函数：参考录音复刻合成 + 多种子选优（时长合理性 + 回听识别相似度）+ 后期滤镜。
试音工具 voice_audition.py 与正片配音 tts.py 共用。"""
import difflib
import json
import os
import re
import subprocess

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
VOICE_SRC = os.path.join(ROOT, 'assets/voice-src')
MODEL = os.path.expanduser(os.environ.get('WPE_TTS_MODEL', '~/models/Qwen3-TTS-12Hz-1.7B-Base-4bit'))
XIAOCHEN = os.path.expanduser(os.environ.get('WPE_TTS_DIR', '~/Downloads/晓辰本地复刻'))
GEN = dict(temperature=0.7, top_k=50, top_p=1.0, repetition_penalty=1.5, max_tokens=512)  # 与晓辰复刻参数一致
SEEDS = [42, 7, 13, 21, 99, 123, 256, 777]
GOOD = 1.85  # 达到即停止换种子
TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'


def plausible(text, lang, dur):
    """按字数估一个合理时长区间，太短（被截断）或太长（跑飞）都不要"""
    n = len(re.sub(r'[^\w]', '', text)) if lang == 'zh' else len(text.split())
    lo, hi = (0.18 * n + 0.15, 0.45 * n + 0.8) if lang == 'zh' else (0.22 * n + 0.15, 0.6 * n + 0.9)
    return lo <= dur <= hi


def _norm(s):
    s = re.sub(r'[^\w]', '', s.lower())
    for a, b in (('四零四', '404'), ('四零二', '402'), ('fourohtwo', '402'), ('fourohfour', '404'), ('零点零零二', '0002'), ('0002', '0002'),
                 ('一九九七', '1997'), ('ninetyseven', '97'), ('二十八', '28'), ('twentyeight', '28')):
        s = s.replace(a, b)
    return s


def similar(a, b):
    return difflib.SequenceMatcher(None, _norm(a), _norm(b)).ratio()


def ref_of(name):
    """返回 (参考音频路径, 参考原文)"""
    if name == 'xiaochen':
        return os.path.join(XIAOCHEN, '晓辰参考干声.wav'), open(os.path.join(XIAOCHEN, '参考台词.txt'), encoding='utf-8').read().strip()
    base = os.path.join(VOICE_SRC, name)
    return base + '.wav', open(base + '.txt', encoding='utf-8').read().strip()


def ffmpeg(src, flt, dst):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-filter:a', flt or 'anull', '-ar', '48000', '-ac', '1', dst], check=True)


def duration(path):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path]))


class Synth:
    """加载一次模型和识别器，逐句合成"""

    def __init__(self):
        import mlx.core as mx
        import numpy as np
        import soundfile as sf
        from faster_whisper import WhisperModel
        from mlx_audio.tts.utils import load_model
        from scipy.signal import resample_poly
        self.mx, self.np, self.sf, self.resample = mx, np, sf, resample_poly
        self.model = load_model(MODEL)
        self.asr = WhisperModel('medium', device='cpu', compute_type='int8')

    def hear(self, path, lang, words=False):
        au, sr = self.sf.read(path, dtype='float32')
        segs, _ = self.asr.transcribe(self.resample(au, 16000, sr).astype(self.np.float32), language=lang, beam_size=1, word_timestamps=words)
        segs = list(segs)
        return segs if words else ''.join(x.text for x in segs).strip()

    def line(self, text, ref, lang, dst, carrier='', seeds=SEEDS):
        """合成一句到 dst（48k 单声道、去首尾静音）。返回 {seed, score, asr}"""
        ref_audio, ref_text = ref_of(ref)
        gen_text = carrier + text
        best = None
        for seed in seeds:
            self.mx.random.seed(seed)
            parts = [self.np.asarray(r.audio, dtype=self.np.float32) for r in self.model.generate(
                text=gen_text, ref_audio=ref_audio, ref_text=ref_text,
                lang_code='chinese' if lang == 'zh' else 'english', split_pattern='\n', **GEN)]
            raw = dst + '.raw.wav'
            self.sf.write(raw, self.np.concatenate(parts), self.model.sample_rate)
            cand = dst + f'.s{seed}.wav'
            ffmpeg(raw, TRIM, cand)
            os.remove(raw)
            got = self.hear(cand, lang)
            # 单字句识别常为空，只看时长；其余看时长 + 识别相似度
            score = (1.0 if plausible(gen_text, lang, duration(cand)) else 0.0) + (similar(gen_text, got) if len(gen_text) > 3 else 0.5)
            if best is None or score > best[0]:
                if best:
                    os.remove(best[3])
                best = (score, seed, got, cand)
            else:
                os.remove(cand)
            if score >= GOOD:
                break
        score, seed, got, cand = best
        if carrier:  # 剪掉前缀，只留最后一个字
            au, sr = self.sf.read(cand, dtype='float32')
            words = [w for x in self.hear(cand, lang, words=True) for w in (x.words or [])]
            start = max(0.0, words[-1].start - 0.08) if words else 0.0
            self.sf.write(cand, au[int(start * sr):], sr)
        os.replace(cand, dst)
        return {'seed': seed, 'score': round(score, 2), 'asr': got}


def load_voices():
    return json.load(open(os.path.join(os.path.dirname(__file__), 'voices.json'), encoding='utf-8'))
